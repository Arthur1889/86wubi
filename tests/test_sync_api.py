#!/usr/bin/env python3
"""Unit tests for server/sync_api.py."""

from __future__ import annotations

import http.client
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "server"))

import sync_api  # noqa: E402


class SyncApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory(prefix="86wubi-sync-test-")
        self.db_path = str(Path(self.tmp_dir.name) / "state.db")
        self.server = sync_api.create_server(db_path=self.db_path, host="127.0.0.1", port=0)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server._wubi_conn.close()
        self.thread.join(timeout=3)
        self.tmp_dir.cleanup()

    def request(self, method: str, path: str, body: dict | str | None = None, headers: dict | None = None):
        raw = None
        req_headers = dict(headers or {})
        if isinstance(body, dict):
            raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/json")
        elif isinstance(body, str):
            raw = body.encode("utf-8")

        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=raw,
            headers=req_headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            try:
                return err.code, json.loads(err.read().decode("utf-8"))
            finally:
                err.close()

    def test_health_and_empty_state(self) -> None:
        status, body = self.request("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(body, {"ok": True})

        status, state = self.request("GET", "/api/state?profile=work")
        self.assertEqual(status, 200)
        self.assertEqual(state, {"profile": "work", "updatedAt": 0, "data": None})

    def test_put_get_stale_conflict_force_and_delete(self) -> None:
        payload_new = {"updatedAt": 2000, "progressMap": {"bingdeng": 120}, "note": "五笔"}
        status, res = self.request("PUT", "/api/state?profile=home", payload_new)
        self.assertEqual(status, 200)
        self.assertTrue(res["ok"])
        self.assertEqual(res["updatedAt"], 2000)

        status, fetched = self.request("GET", "/api/state?profile=home")
        self.assertEqual(status, 200)
        self.assertEqual(fetched["data"]["progressMap"]["bingdeng"], 120)
        self.assertEqual(fetched["data"]["note"], "五笔")

        # Older payload should return stale=True with server data
        payload_old = {"updatedAt": 1000, "progressMap": {"bingdeng": 10}}
        status, stale_res = self.request("PUT", "/api/state?profile=home", payload_old)
        self.assertEqual(status, 200)
        self.assertFalse(stale_res["ok"])
        self.assertTrue(stale_res["stale"])
        self.assertEqual(stale_res["data"]["progressMap"]["bingdeng"], 120)

        # force=1 overrides stale check
        status, force_res = self.request("PUT", "/api/state?profile=home&force=1", payload_old)
        self.assertEqual(status, 200)
        self.assertTrue(force_res["ok"])

        status, del_res = self.request("DELETE", "/api/state?profile=home")
        self.assertEqual(status, 200)
        self.assertEqual(del_res["deleted"], 1)

        status, after_del = self.request("GET", "/api/state?profile=home")
        self.assertIsNone(after_del["data"])

    def test_invalid_inputs_and_profile_sanitization(self) -> None:
        # Invalid Content-Length should return 400 cleanly instead of crashing 500
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.putrequest("PUT", "/api/state")
        conn.putheader("Content-Length", "not-a-number")
        conn.endheaders()
        resp = conn.getresponse()
        body = json.loads(resp.read().decode("utf-8"))
        conn.close()
        self.assertEqual(resp.status, 400)
        self.assertEqual(body["error"], "invalid content-length")

        status, body = self.request("PUT", "/api/state", "{bad json")
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], "invalid json")

        status, body = self.request("PUT", "/api/state", "[1,2,3]")
        self.assertEqual(status, 400)
        self.assertEqual(body["error"], "json root must be object")

        status, res = self.request("PUT", "/api/state?profile=../evil", {"updatedAt": 500})
        self.assertEqual(status, 200)
        self.assertEqual(res["profile"], "default")

    def test_persistence_across_restart(self) -> None:
        self.request("PUT", "/api/state?profile=persist", {"updatedAt": 999, "ok": 1})
        self.server.shutdown()
        self.server.server_close()
        self.server._wubi_conn.close()
        self.thread.join(timeout=3)

        self.server = sync_api.create_server(db_path=self.db_path, host="127.0.0.1", port=0)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

        status, fetched = self.request("GET", "/api/state?profile=persist")
        self.assertEqual(status, 200)
        self.assertEqual(fetched["updatedAt"], 999)
        self.assertEqual(fetched["data"]["ok"], 1)


if __name__ == "__main__":
    unittest.main()
