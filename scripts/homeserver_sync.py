#!/usr/bin/env python3
"""24/7 homeserver daemon: keep 86wubi repo, static www root, deploy configs, and GitHub in sync."""

from __future__ import annotations

import argparse
import fcntl
import hashlib
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import subprocess
import sys
import time

REPO_DIR = Path(__file__).resolve().parent.parent
BASE_DIR = REPO_DIR.parent
WEB_DIR = REPO_ROOT_WEB = REPO_DIR / "web"
SERVER_DIR = REPO_DIR / "server"
DEPLOY_DIR = REPO_DIR / "deploy"
WWW_DIR = BASE_DIR / "www"
LOG_PATH = BASE_DIR / "sync.log"
LOCK_PATH = Path("/tmp/86wubi-homeserver-sync.lock")
SELF_PATH = Path(__file__).resolve()

HTTPS_ORIGIN = "https://github.com/Arthur1889/86wubi.git"
ROOT_LICENSE_ITEMS = ["LICENSE", "THIRD_PARTY_LICENSES.md", "LICENSES"]

IGNORED_DIRS = {".git", "__pycache__"}
IGNORED_NAMES = {".DS_Store"}
POLL_INTERVAL_SEC = 2.0
DEBOUNCE_SEC = 3.0
GITHUB_INTERVAL_SEC = 30.0


def setup_logger() -> logging.Logger:
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    logger = logging.getLogger("86wubi-homeserver-sync")
    logger.setLevel(logging.INFO)
    if not logger.handlers:
        fmt = logging.Formatter("%(asctime)s [%(levelname)s] %(message)s")
        fh = RotatingFileHandler(LOG_PATH, maxBytes=1_000_000, backupCount=2, encoding="utf-8")
        fh.setFormatter(fmt)
        sh = logging.StreamHandler(sys.stdout)
        sh.setFormatter(fmt)
        logger.addHandler(fh)
        logger.addHandler(sh)
    return logger


def run_cmd(cmd: list[str], cwd: Path | None = None, env_extra: dict[str, str] | None = None, timeout: int = 30) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    if env_extra:
        env.update(env_extra)
    try:
        return subprocess.run(
            cmd,
            cwd=str(cwd) if cwd else None,
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired as exc:
        return subprocess.CompletedProcess(
            cmd,
            returncode=124,
            stdout=(exc.stdout.decode("utf-8", "replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")),
            stderr=f"Command timed out after {timeout}s",
        )


def get_head_sha() -> str:
    res = run_cmd(["git", "rev-parse", "HEAD"], cwd=REPO_DIR, timeout=10)
    return res.stdout.strip() if res.returncode == 0 else ""


def file_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else ""


def snapshot_repo() -> tuple[str, dict[str, tuple[int, int]], int]:
    """Snapshot HEAD SHA, file mtime/size (excluding .git and assets/gif/), and gif mtime."""
    state: dict[str, tuple[int, int]] = {}
    gif_rel = Path("web/assets/gif")
    for root, dirs, files in os.walk(REPO_DIR):
        rel_root = Path(root).relative_to(REPO_DIR)
        dirs[:] = sorted(
            d for d in dirs
            if d not in IGNORED_DIRS and (rel_root / d) != gif_rel
        )
        for name in sorted(files):
            if name in IGNORED_NAMES or name.endswith(".pyc"):
                continue
            p = Path(root) / name
            try:
                st = p.stat()
                state[str(p.relative_to(REPO_DIR))] = (st.st_mtime_ns, st.st_size)
            except OSError:
                continue
    try:
        gif_mtime = (REPO_DIR / gif_rel).stat().st_mtime_ns
    except OSError:
        gif_mtime = 0
    return get_head_sha(), state, gif_mtime


def mirror_to_www(logger: logging.Logger) -> bool:
    """Sync `web/` + licenses to `www/`, sync deploy/server files, and recreate containers if changed."""
    WWW_DIR.mkdir(parents=True, exist_ok=True)
    sources: list[str] = []
    if WEB_DIR.is_dir():
        sources.append("web/")
    for item in ROOT_LICENSE_ITEMS:
        if (REPO_DIR / item).exists():
            sources.append(item)

    if not sources:
        logger.error("No web/ sources found in %s", REPO_DIR)
        return False

    res = run_cmd(
        [
            "rsync",
            "-a",
            "--delete",
            "--chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r",
            *sources,
            f"{WWW_DIR}/",
        ],
        cwd=REPO_DIR,
        timeout=60,
    )
    if res.returncode != 0:
        logger.error("Failed mirroring to www: %s", res.stderr.strip())
        return False

    compose_changed = False
    deploy_copies = [
        (DEPLOY_DIR / "nginx.conf", BASE_DIR / "nginx.conf"),
        (DEPLOY_DIR / "docker-compose.yml", BASE_DIR / "docker-compose.yml"),
        (SERVER_DIR / "sync_api.py", BASE_DIR / "sync_api.py"),
    ]
    for src, dst in deploy_copies:
        if src.is_file():
            src_bytes = src.read_bytes()
            dst_bytes = dst.read_bytes() if dst.is_file() else b""
            if src_bytes != dst_bytes:
                dst.write_bytes(src_bytes)
                run_cmd(["chmod", "644", str(dst)], timeout=5)
                compose_changed = True

    if compose_changed:
        (BASE_DIR / "data").mkdir(parents=True, exist_ok=True)
        up_res = run_cmd(["docker", "compose", "up", "-d", "--force-recreate"], cwd=BASE_DIR, timeout=60)
        logger.info("Updated deploy configs and recreated 86wubi containers (rc=%d).", up_res.returncode)

    head_sha = get_head_sha()[:7] or "dev"
    src_index = WEB_DIR / "index.html"
    www_index = WWW_DIR / "index.html"
    if src_index.is_file():
        html = src_index.read_text(encoding="utf-8")
        if "<head>" in html and "<base " not in html:
            www_index.write_text(
                html.replace("<head>", f'<head>\n\t<base href="/v-{head_sha}/">', 1),
                encoding="utf-8",
            )
            run_cmd(["chmod", "644", str(www_index)], timeout=5)

    logger.info("Updated live www root (%d sources, HEAD=%s).", len(sources), head_sha)
    return True


def commit_local_edits(logger: logging.Logger) -> bool:
    """Commit any direct local changes inside repo/ on homeserver."""
    git_base = ["git", "-c", "core.filemode=false"]
    status = run_cmd([*git_base, "status", "--porcelain"], cwd=REPO_DIR, timeout=15)
    if status.returncode != 0 or not status.stdout.strip():
        return False

    add_res = run_cmd([*git_base, "add", "-A"], cwd=REPO_DIR, timeout=20)
    if add_res.returncode != 0:
        logger.error("git add failed: %s", add_res.stderr.strip())
        return False

    staged = run_cmd([*git_base, "diff", "--cached", "--name-only"], cwd=REPO_DIR, timeout=15)
    changed = [line.strip() for line in staged.stdout.splitlines() if line.strip()]
    if not changed:
        return False

    preview = ", ".join(changed[:4])
    if len(changed) > 4:
        preview += f" (+{len(changed) - 4} more)"
    msg = f"chore(homeserver-sync): update {preview}"
    commit_res = run_cmd([*git_base, "commit", "-m", msg], cwd=REPO_DIR, timeout=20)
    if commit_res.returncode != 0:
        logger.error("git commit failed: %s", commit_res.stderr.strip())
        return False
    logger.info("Committed local homeserver edit: %s", msg)
    return True


def sync_github(logger: logging.Logger, last_push_err: list[str]) -> bool:
    """Fetch origin/master, fast-forward/rebase incoming commits, and push local commits."""
    git_base = ["git", "-c", "core.filemode=false"]
    git_env = {
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_SSH_COMMAND": "ssh -o BatchMode=yes -o ConnectTimeout=8",
    }
    updated_tree = False

    fetch_res = run_cmd([*git_base, "fetch", "origin", "master"], cwd=REPO_DIR, env_extra=git_env, timeout=30)
    if fetch_res.returncode != 0:
        run_cmd(
            [*git_base, "fetch", HTTPS_ORIGIN, "master:refs/remotes/origin/master"],
            cwd=REPO_DIR,
            env_extra={"GIT_TERMINAL_PROMPT": "0"},
            timeout=30,
        )

    counts = run_cmd(
        [*git_base, "rev-list", "--left-right", "--count", "HEAD...origin/master"],
        cwd=REPO_DIR,
        timeout=10,
    )
    ahead = behind = 0
    if counts.returncode == 0 and len(counts.stdout.split()) == 2:
        ahead_s, behind_s = counts.stdout.split()
        ahead, behind = int(ahead_s), int(behind_s)

    if behind > 0:
        if ahead == 0:
            merge_res = run_cmd([*git_base, "merge", "--ff-only", "origin/master"], cwd=REPO_DIR, timeout=20)
            if merge_res.returncode == 0:
                logger.info("Fast-forwarded %d commit(s) from GitHub origin/master.", behind)
                updated_tree = True
            else:
                logger.error("Fast-forward failed: %s", merge_res.stderr.strip())
        else:
            rebase_res = run_cmd([*git_base, "rebase", "origin/master"], cwd=REPO_DIR, timeout=25)
            if rebase_res.returncode == 0:
                logger.info("Rebased %d local commit(s) onto origin/master.", ahead)
                updated_tree = True
            else:
                run_cmd([*git_base, "rebase", "--abort"], cwd=REPO_DIR, timeout=10)
                logger.error("Rebase conflict with origin/master; aborted: %s", rebase_res.stderr.strip())

    if updated_tree:
        mirror_to_www(logger)

    counts_after = run_cmd(
        [*git_base, "rev-list", "--left-right", "--count", "HEAD...origin/master"],
        cwd=REPO_DIR,
        timeout=10,
    )
    ahead_now = int(counts_after.stdout.split()[0]) if counts_after.returncode == 0 else ahead
    if ahead_now > 0:
        push_res = run_cmd([*git_base, "push", "origin", "master"], cwd=REPO_DIR, env_extra=git_env, timeout=35)
        if push_res.returncode == 0:
            last_push_err[0] = ""
            logger.info("Pushed %d commit(s) to GitHub origin/master.", ahead_now)
        else:
            err = (push_res.stderr or push_res.stdout).strip()
            if err != last_push_err[0]:
                last_push_err[0] = err
                logger.warning("GitHub push pending (%d commit(s) ahead): %s", ahead_now, err)

    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="86wubi homeserver sync service.")
    parser.add_argument("--once", action="store_true", help="Run a single sync cycle and exit.")
    args = parser.parse_args()

    logger = setup_logger()
    startup_hash = file_sha256(SELF_PATH)

    with open(LOCK_PATH, "w", encoding="utf-8") as lock_file:
        try:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | (fcntl.LOCK_NB if not args.once else 0))
        except BlockingIOError:
            logger.info("Another homeserver_sync instance is running; exiting.")
            return 0

        last_push_err = [""]
        mirror_to_www(logger)
        commit_local_edits(logger)
        sync_github(logger, last_push_err)

        if args.once:
            return 0

        logger.info("Started 86wubi homeserver watcher on %s", REPO_DIR)
        last_snap = snapshot_repo()
        last_mirrored_head = get_head_sha()
        dirty_since: float | None = None
        last_gh_sync = time.monotonic()

        while True:
            time.sleep(POLL_INTERVAL_SEC)
            curr_snap = snapshot_repo()
            now = time.monotonic()

            if curr_snap != last_snap:
                last_snap = curr_snap
                dirty_since = now
                continue

            head_changed = get_head_sha() != last_mirrored_head
            if head_changed or (dirty_since is not None and (now - dirty_since) >= DEBOUNCE_SEC):
                dirty_since = None
                commit_local_edits(logger)
                if mirror_to_www(logger):
                    last_mirrored_head = get_head_sha()
                sync_github(logger, last_push_err)
                last_gh_sync = now
                last_snap = snapshot_repo()
            elif dirty_since is None and (now - last_gh_sync) >= GITHUB_INTERVAL_SEC:
                last_gh_sync = now
                sync_github(logger, last_push_err)
                if get_head_sha() != last_mirrored_head:
                    if mirror_to_www(logger):
                        last_mirrored_head = get_head_sha()
                    last_snap = snapshot_repo()

            if startup_hash and file_sha256(SELF_PATH) != startup_hash:
                logger.info("Detected updated homeserver_sync.py; reloading process.")
                fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)
                os.execv(sys.executable, [sys.executable, str(SELF_PATH), *sys.argv[1:]])

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
