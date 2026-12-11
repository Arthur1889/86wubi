#!/usr/bin/env python3
"""Watch 86wubi workspace changes, hot-sync to homeserver, and auto-commit/push to GitHub."""

from __future__ import annotations

import argparse
import fcntl
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import subprocess
import sys
import time

REPO_DIR = Path(__file__).resolve().parent.parent
LOG_PATH = Path.home() / "Library" / "Logs" / "86wubi-sync.log"
LOCK_PATH = Path("/tmp/86wubi-sync.lock")

HOMESERVER_HOST = "homeserver"
HOMESERVER_WWW = f"{HOMESERVER_HOST}:/home/arthur/dockers/86wubi/www/"
HOMESERVER_BASE = f"{HOMESERVER_HOST}:/home/arthur/dockers/86wubi/"

WEB_ITEMS = [
    "index.html",
    "style.css",
    "script.js",
    "wubi-data.js",
    "alpinejs-3.12.2.js",
    "LICENSE",
    "THIRD_PARTY_LICENSES.md",
    "LICENSES",
    "cache",
]

IGNORED_DIRS = {".git", "__pycache__"}
IGNORED_NAMES = {".DS_Store"}
POLL_INTERVAL_SEC = 2.0
DEBOUNCE_SEC = 4.0
RETRY_INTERVAL_SEC = 60.0


def setup_logger() -> logging.Logger:
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    logger = logging.getLogger("86wubi-sync")
    logger.setLevel(logging.INFO)
    if not logger.handlers:
        fmt = logging.Formatter("%(asctime)s [%(levelname)s] %(message)s")
        file_handler = RotatingFileHandler(LOG_PATH, maxBytes=1_000_000, backupCount=2, encoding="utf-8")
        file_handler.setFormatter(fmt)
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(fmt)
        logger.addHandler(file_handler)
        logger.addHandler(stream_handler)
    return logger


def run_cmd(cmd: list[str], cwd: Path | None = None, env_extra: dict[str, str] | None = None, timeout: int = 30) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    if env_extra:
        env.update(env_extra)
    return subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        env=env,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def snapshot_workspace() -> tuple[dict[str, tuple[int, int]], int]:
    """Return mtime/size map for top-level/code files and cache dir mtime."""
    state: dict[str, tuple[int, int]] = {}
    for root, dirs, files in os.walk(REPO_DIR):
        rel_root = Path(root).relative_to(REPO_DIR)
        dirs[:] = sorted(d for d in dirs if d not in IGNORED_DIRS and not (rel_root == Path(".") and d == "cache"))
        for name in sorted(files):
            if name in IGNORED_NAMES or name.endswith(".pyc"):
                continue
            p = Path(root) / name
            try:
                st = p.stat()
                state[str(p.relative_to(REPO_DIR))] = (st.st_mtime_ns, st.st_size)
            except OSError:
                continue
    cache_dir = REPO_DIR / "cache"
    try:
        cache_mtime = cache_dir.stat().st_mtime_ns
    except OSError:
        cache_mtime = 0
    return state, cache_mtime


def sync_to_homeserver(logger: logging.Logger) -> bool:
    """Hot-sync static site files and deploy configs to homeserver."""
    ping = run_cmd(
        ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=4", HOMESERVER_HOST, "true"],
        timeout=8,
    )
    if ping.returncode != 0:
        logger.warning("homeserver unreachable; will retry later: %s", ping.stderr.strip())
        return False

    existing_items = [item for item in WEB_ITEMS if (REPO_DIR / item).exists()]
    rsync_cmd = [
        "rsync",
        "-rlptDz",
        "--delete",
        "--exclude=.DS_Store",
        "-e",
        "ssh -o BatchMode=yes -o ConnectTimeout=5",
        *existing_items,
        HOMESERVER_WWW,
    ]
    res = run_cmd(rsync_cmd, cwd=REPO_DIR, timeout=120)
    if res.returncode != 0:
        logger.error("rsync web root failed: %s", res.stderr.strip())
        return False

    chmod_res = run_cmd(
        [
            "ssh",
            "-o",
            "BatchMode=yes",
            "-o",
            "ConnectTimeout=5",
            HOMESERVER_HOST,
            "chmod -R u+rwX,go+rX,go-w /home/arthur/dockers/86wubi/www",
        ],
        timeout=30,
    )
    if chmod_res.returncode != 0:
        logger.warning("chmod on homeserver failed: %s", chmod_res.stderr.strip())

    deploy_dir = REPO_DIR / "deploy"
    if deploy_dir.is_dir():
        deploy_res = run_cmd(
            [
                "rsync",
                "-rlptDz",
                "-e",
                "ssh -o BatchMode=yes -o ConnectTimeout=5",
                "deploy/docker-compose.yml",
                "deploy/nginx.conf",
                HOMESERVER_BASE,
            ],
            cwd=REPO_DIR,
            timeout=30,
        )
        if deploy_res.returncode != 0:
            logger.warning("rsync deploy configs failed: %s", deploy_res.stderr.strip())

    logger.info("Synced static web assets to homeserver (%d top-level items).", len(existing_items))
    return True


def commit_and_push_github(logger: logging.Logger) -> bool:
    """Commit local changes (ignoring filemode) and push to origin master."""
    git_base = ["git", "-c", "core.filemode=false"]
    status = run_cmd([*git_base, "status", "--porcelain"], cwd=REPO_DIR, timeout=20)
    if status.returncode != 0:
        logger.error("git status failed: %s", status.stderr.strip())
        return False

    if status.stdout.strip():
        add_res = run_cmd([*git_base, "add", "-A"], cwd=REPO_DIR, timeout=30)
        if add_res.returncode != 0:
            logger.error("git add failed: %s", add_res.stderr.strip())
            return False

        staged = run_cmd([*git_base, "diff", "--cached", "--name-only"], cwd=REPO_DIR, timeout=20)
        changed_files = [line.strip() for line in staged.stdout.splitlines() if line.strip()]
        if changed_files:
            preview = ", ".join(changed_files[:4])
            if len(changed_files) > 4:
                preview += f" (+{len(changed_files) - 4} more)"
            msg = f"chore(auto-sync): update {preview}"
            commit_res = run_cmd(
                [*git_base, "commit", "-m", msg],
                cwd=REPO_DIR,
                env_extra={"WUBI_AUTO_SYNC": "1"},
                timeout=30,
            )
            if commit_res.returncode != 0:
                logger.error("git commit failed: %s", commit_res.stderr.strip())
                return False
            logger.info("Created local commit: %s", msg)

    ahead = run_cmd(
        [*git_base, "rev-list", "--count", "origin/master..HEAD"],
        cwd=REPO_DIR,
        timeout=15,
    )
    ahead_count = int(ahead.stdout.strip() or "0") if ahead.returncode == 0 else 1
    if ahead_count == 0:
        return True

    git_env = {
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_SSH_COMMAND": "ssh -o BatchMode=yes -o ConnectTimeout=8",
    }
    push_res = run_cmd([*git_base, "push", "origin", "master"], cwd=REPO_DIR, env_extra=git_env, timeout=45)
    if push_res.returncode != 0:
        err = (push_res.stderr or push_res.stdout).strip()
        logger.warning("GitHub push pending (%d commit(s) ahead): %s", ahead_count, err)
        return False

    logger.info("Pushed %d commit(s) to GitHub origin/master.", ahead_count)
    return True


def run_sync_cycle(logger: logging.Logger) -> tuple[bool, bool]:
    hs_ok = sync_to_homeserver(logger)
    gh_ok = commit_and_push_github(logger)
    return hs_ok, gh_ok


def watch_loop(logger: logging.Logger) -> None:
    logger.info("Started 86wubi watcher on %s", REPO_DIR)
    last_snap = snapshot_workspace()
    dirty_since: float | None = None
    needs_hs_retry = False
    needs_gh_retry = False
    last_retry_ts = 0.0

    # Initial check on startup in case unpushed/unsynced changes already exist
    hs_ok, gh_ok = run_sync_cycle(logger)
    needs_hs_retry = not hs_ok
    needs_gh_retry = not gh_ok
    last_retry_ts = time.monotonic()

    while True:
        time.sleep(POLL_INTERVAL_SEC)
        curr_snap = snapshot_workspace()
        now = time.monotonic()

        if curr_snap != last_snap:
            last_snap = curr_snap
            dirty_since = now
            continue

        if dirty_since is not None and (now - dirty_since) >= DEBOUNCE_SEC:
            dirty_since = None
            hs_ok, gh_ok = run_sync_cycle(logger)
            needs_hs_retry = not hs_ok
            needs_gh_retry = not gh_ok
            last_retry_ts = now
            last_snap = snapshot_workspace()
        elif (needs_hs_retry or needs_gh_retry) and (now - last_retry_ts) >= RETRY_INTERVAL_SEC:
            last_retry_ts = now
            if needs_hs_retry:
                needs_hs_retry = not sync_to_homeserver(logger)
            if needs_gh_retry:
                needs_gh_retry = not commit_and_push_github(logger)


def main() -> int:
    parser = argparse.ArgumentParser(description="86wubi auto-sync to homeserver and GitHub.")
    parser.add_argument("--once", action="store_true", help="Run a single sync/commit/push cycle and exit.")
    args = parser.parse_args()

    logger = setup_logger()
    LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(LOCK_PATH, "w", encoding="utf-8") as lock_file:
        try:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | (fcntl.LOCK_NB if not args.once else 0))
        except BlockingIOError:
            logger.info("Another watcher instance is already running; exiting.")
            return 0

        if args.once:
            hs_ok, gh_ok = run_sync_cycle(logger)
            return 0 if (hs_ok and gh_ok) else 1
        watch_loop(logger)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
