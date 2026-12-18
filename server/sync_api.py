#!/usr/bin/env python3
"""Lightweight SQLite state sync HTTP server for 86wubi."""

from __future__ import annotations

from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
import sqlite3
import threading
import time
import urllib.parse

DEFAULT_DB_PATH = os.environ.get("WUBI_SYNC_DB", "/data/state.db")
DEFAULT_PORT = int(os.environ.get("WUBI_SYNC_PORT", "8080"))
MAX_BODY_BYTES = 5 * 1024 * 1024
PROFILE_RE = re.compile(r"^[a-zA-Z0-9_-]{1,48}$")


def init_db(db_path: str) -> sqlite3.Connection:
    parent = os.path.dirname(os.path.abspath(db_path))
    if parent:
        os.makedirs(parent, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS profiles (
            profile TEXT PRIMARY KEY,
            updated_at INTEGER NOT NULL,
            payload TEXT NOT NULL
        )
        """
    )
    conn.commit()
    return conn


def clean_profile(raw: str | None) -> str:
    val = (raw or "default").strip()
    return val if PROFILE_RE.match(val) else "default"


def parse_updated_at(raw_val) -> int | None:
    if raw_val is None or raw_val == "":
        return int(time.time() * 1000)
    try:
        parsed = int(raw_val)
    except (TypeError, ValueError):
        return None
    return max(0, parsed)


def make_handler(conn: sqlite3.Connection, db_lock: threading.Lock):
    class SyncHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args) -> None:
            return

        def send_json(self, status: int, body: dict) -> None:
            raw = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/api/health":
                self.send_json(HTTPStatus.OK, {"ok": True})
                return

            if parsed.path == "/api/state":
                qs = urllib.parse.parse_qs(parsed.query)
                profile = clean_profile(qs.get("profile", ["default"])[0])
                with db_lock:
                    row = conn.execute(
                        "SELECT updated_at, payload FROM profiles WHERE profile = ?",
                        (profile,),
                    ).fetchone()
                if not row:
                    self.send_json(HTTPStatus.OK, {"profile": profile, "updatedAt": 0, "data": None})
                    return
                updated_at, payload_str = row
                try:
                    data_obj = json.loads(payload_str)
                except json.JSONDecodeError:
                    data_obj = None
                self.send_json(HTTPStatus.OK, {"profile": profile, "updatedAt": updated_at, "data": data_obj})
                return

            self.send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})

        def do_PUT(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != "/api/state":
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
                return

            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "invalid content-length"})
                return

            if length <= 0 or length > MAX_BODY_BYTES:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "invalid payload size"})
                return

            raw = self.rfile.read(length)
            try:
                data_obj = json.loads(raw.decode("utf-8"))
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "invalid json"})
                return
            if not isinstance(data_obj, dict):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "json root must be object"})
                return

            updated_at = parse_updated_at(data_obj.get("updatedAt"))
            if updated_at is None:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "invalid updatedAt"})
                return

            qs = urllib.parse.parse_qs(parsed.query)
            profile = clean_profile(qs.get("profile", ["default"])[0])
            force_overwrite = qs.get("force", ["0"])[0] == "1"
            payload_str = json.dumps(data_obj, ensure_ascii=False, separators=(",", ":"))

            with db_lock:
                row = conn.execute(
                    "SELECT updated_at, payload FROM profiles WHERE profile = ?",
                    (profile,),
                ).fetchone()
                if row and not force_overwrite and int(row[0] or 0) > updated_at:
                    try:
                        server_data = json.loads(row[1])
                    except json.JSONDecodeError:
                        server_data = None
                    self.send_json(
                        HTTPStatus.OK,
                        {
                            "ok": False,
                            "stale": True,
                            "profile": profile,
                            "serverUpdatedAt": int(row[0] or 0),
                            "data": server_data,
                        },
                    )
                    return

                conn.execute(
                    """
                    INSERT INTO profiles (profile, updated_at, payload)
                    VALUES (?, ?, ?)
                    ON CONFLICT(profile) DO UPDATE SET
                        updated_at = excluded.updated_at,
                        payload = excluded.payload
                    """,
                    (profile, updated_at, payload_str),
                )
                conn.commit()

            self.send_json(HTTPStatus.OK, {"ok": True, "profile": profile, "updatedAt": updated_at})

        def do_DELETE(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != "/api/state":
                self.send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
                return
            qs = urllib.parse.parse_qs(parsed.query)
            profile = clean_profile(qs.get("profile", ["default"])[0])
            with db_lock:
                cur = conn.execute("DELETE FROM profiles WHERE profile = ?", (profile,))
                conn.commit()
            self.send_json(HTTPStatus.OK, {"ok": True, "profile": profile, "deleted": cur.rowcount})

    return SyncHandler


def create_server(db_path: str = DEFAULT_DB_PATH, host: str = "0.0.0.0", port: int = DEFAULT_PORT):
    """Create a configured ThreadingHTTPServer bound to `(host, port)` backed by `db_path`."""
    conn = init_db(db_path)
    db_lock = threading.Lock()
    handler = make_handler(conn, db_lock)
    server = ThreadingHTTPServer((host, port), handler)
    server._wubi_conn = conn  # type: ignore[attr-defined]
    return server


def main() -> None:
    server = create_server(DEFAULT_DB_PATH, "0.0.0.0", DEFAULT_PORT)
    print(f"86wubi sync API listening on 0.0.0.0:{DEFAULT_PORT} (db={DEFAULT_DB_PATH})", flush=True)
    try:
        server.serve_forever()
    finally:
        server._wubi_conn.close()  # type: ignore[attr-defined]


if __name__ == "__main__":
    main()
