#!/usr/bin/env python3
"""Minimal local HTTP dev server serving the 86wubi repository root."""

from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve 86wubi static files locally.")
    parser.add_argument("port", nargs="?", type=int, default=18767, help="Port (default: 18767)")
    parser.add_argument("--bind", "-b", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    parser.add_argument("--directory", "-d", default=str(REPO_ROOT), help="Directory to serve")
    args = parser.parse_args()

    handler = partial(SimpleHTTPRequestHandler, directory=args.directory)
    with ThreadingHTTPServer((args.bind, args.port), handler) as httpd:
        print(f"Serving 86wubi ({args.directory}) at http://{args.bind}:{args.port}/")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
