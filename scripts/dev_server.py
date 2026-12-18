#!/usr/bin/env python3
"""Local HTTP development server for 86wubi (`web/` static files + optional `/api/*` sync DB)."""

from __future__ import annotations

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import tempfile
import threading
import urllib.request

REPO_ROOT = Path(__file__).resolve().parent.parent
WEB_ROOT = REPO_ROOT / "web"

if str(REPO_ROOT / "server") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "server"))


class DevHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".md": "text/markdown; charset=utf-8",
    }
    api_base_url: str | None = None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0].lstrip("/")
        if clean in ("LICENSE", "THIRD_PARTY_LICENSES.md") or clean.startswith("LICENSES/"):
            candidate = REPO_ROOT / clean
            if candidate.exists():
                return str(candidate)
        return super().translate_path(path)

    def _proxy_api(self, method: str) -> None:
        if not self.api_base_url:
            self.send_error(501, "API proxy disabled (start with --with-api to enable /api/*)")
            return
        length = int(self.headers.get("Content-Length") or "0")
        body = self.rfile.read(length) if length > 0 else None
        headers = {}
        if "Content-Type" in self.headers:
            headers["Content-Type"] = self.headers["Content-Type"]
        req = urllib.request.Request(
            f"{self.api_base_url}{self.path}",
            data=body,
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                raw = resp.read()
                self.send_response(resp.status)
                for k, v in resp.headers.items():
                    if k.lower() in ("content-type", "cache-control", "content-length"):
                        self.send_header(k, v)
                self.end_headers()
                self.wfile.write(raw)
        except urllib.error.HTTPError as err:
            raw = err.read()
            self.send_response(err.code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path.startswith("/api/"):
            self._proxy_api("GET")
            return
        super().do_GET()

    def do_PUT(self) -> None:
        if self.path.startswith("/api/"):
            self._proxy_api("PUT")
            return
        self.send_error(405)

    def do_DELETE(self) -> None:
        if self.path.startswith("/api/"):
            self._proxy_api("DELETE")
            return
        self.send_error(405)


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve 86wubi static files locally.")
    parser.add_argument("port", nargs="?", type=int, default=18767, help="Port (default: 18767)")
    parser.add_argument("--bind", "-b", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    parser.add_argument("--with-api", action="store_true", help="Also run temporary local SQLite /api/* server")
    parser.add_argument("--db", default="", help="Optional SQLite DB path when --with-api is set")
    args = parser.parse_args()

    api_srv = None
    tmp_dir = None
    if args.with_api:
        import sync_api
        db_path = args.db
        if not db_path:
            tmp_dir = tempfile.TemporaryDirectory(prefix="86wubi-dev-api-")
            db_path = str(Path(tmp_dir.name) / "state.db")
        api_srv = sync_api.create_server(db_path=db_path, host="127.0.0.1", port=0)
        api_port = api_srv.server_address[1]
        threading.Thread(target=api_srv.serve_forever, daemon=True).start()
        DevHandler.api_base_url = f"http://127.0.0.1:{api_port}"
        print(f"Mounted local sync API at /api/* (db={db_path})")

    httpd = ThreadingHTTPServer((args.bind, args.port), DevHandler)
    print(f"Serving 86wubi ({WEB_ROOT}) at http://{args.bind}:{args.port}/")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
        if api_srv is not None:
            api_srv.shutdown()
            api_srv.server_close()
            api_srv._wubi_conn.close()
        if tmp_dir is not None:
            tmp_dir.cleanup()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
