#!/usr/bin/env python3
"""Sync local Mac edits to homeserver repo (and GitHub) cleanly on demand or post-commit."""

from __future__ import annotations

import argparse
import os
from pathlib import Path
import subprocess
import sys

REPO_DIR = Path(__file__).resolve().parent.parent
HOMESERVER_REMOTE = "homeserver"
HOMESERVER_REPO_URL = "ssh://homeserver/home/arthur/dockers/86wubi/repo"


def run_cmd(
    cmd: list[str],
    cwd: Path | None = None,
    env_extra: dict[str, str] | None = None,
    timeout: int = 45,
) -> subprocess.CompletedProcess[str]:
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


def ensure_homeserver_remote() -> None:
    git_base = ["git", "-c", "core.filemode=false"]
    check = run_cmd([*git_base, "remote", "get-url", HOMESERVER_REMOTE], cwd=REPO_DIR, timeout=10)
    if check.returncode != 0:
        run_cmd([*git_base, "remote", "add", HOMESERVER_REMOTE, HOMESERVER_REPO_URL], cwd=REPO_DIR, timeout=10)
    elif check.stdout.strip() != HOMESERVER_REPO_URL:
        run_cmd([*git_base, "remote", "set-url", HOMESERVER_REMOTE, HOMESERVER_REPO_URL], cwd=REPO_DIR, timeout=10)


def sync_from_mac(push_only: bool = False) -> int:
    git_base = ["git", "-c", "core.filemode=false"]
    git_env = {
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_SSH_COMMAND": "ssh -o BatchMode=yes -o ConnectTimeout=8",
    }
    ensure_homeserver_remote()

    if not push_only:
        status = run_cmd([*git_base, "status", "--porcelain"], cwd=REPO_DIR, timeout=20)
        if status.returncode == 0 and status.stdout.strip():
            add_res = run_cmd([*git_base, "add", "-A"], cwd=REPO_DIR, timeout=30)
            if add_res.returncode != 0:
                print(f"git add failed: {add_res.stderr.strip()}", file=sys.stderr)
                return 1
            staged = run_cmd([*git_base, "diff", "--cached", "--name-only"], cwd=REPO_DIR, timeout=20)
            changed = [line.strip() for line in staged.stdout.splitlines() if line.strip()]
            if changed:
                preview = ", ".join(changed[:4])
                if len(changed) > 4:
                    preview += f" (+{len(changed) - 4} more)"
                msg = f"chore(sync): update {preview}"
                commit_res = run_cmd(
                    [*git_base, "commit", "-m", msg],
                    cwd=REPO_DIR,
                    env_extra={"WUBI_AUTO_SYNC": "1"},
                    timeout=30,
                )
                if commit_res.returncode != 0:
                    print(f"git commit failed: {commit_res.stderr.strip()}", file=sys.stderr)
                    return 1
                print(f"Committed: {msg}")

    # Rebase onto homeserver if homeserver has newer commits (e.g. from GitHub/Ubuntu)
    pull_res = run_cmd(
        [*git_base, "pull", "--rebase", HOMESERVER_REMOTE, "master"],
        cwd=REPO_DIR,
        env_extra=git_env,
        timeout=30,
    )
    if pull_res.returncode != 0 and "couldn't find remote ref" not in pull_res.stderr:
        print(f"Warning: pull from homeserver skipped/failed: {pull_res.stderr.strip()}", file=sys.stderr)

    hs_push = run_cmd(
        [*git_base, "push", HOMESERVER_REMOTE, "master"],
        cwd=REPO_DIR,
        env_extra=git_env,
        timeout=45,
    )
    if hs_push.returncode == 0:
        print("Synced to homeserver repo (homeserver service will update www & GitHub).")
    else:
        print(f"Warning: push to homeserver failed: {hs_push.stderr.strip()}", file=sys.stderr)

    gh_push = run_cmd(
        [*git_base, "push", "origin", "master"],
        cwd=REPO_DIR,
        env_extra=git_env,
        timeout=45,
    )
    if gh_push.returncode == 0:
        print("Pushed directly to GitHub origin/master.")
    else:
        print("GitHub push delegated to homeserver (or awaiting SSH key):", gh_push.stderr.strip().splitlines()[0])

    return 0 if hs_push.returncode == 0 or gh_push.returncode == 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Push local 86wubi changes to homeserver and GitHub.")
    parser.add_argument("--once", action="store_true", help="Commit local edits (if any) and push to homeserver & GitHub.")
    parser.add_argument("--push-only", action="store_true", help="Push existing commits without creating a new commit.")
    args = parser.parse_args()
    return sync_from_mac(push_only=args.push_only)


if __name__ == "__main__":
    raise SystemExit(main())
