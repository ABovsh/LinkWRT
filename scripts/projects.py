#!/usr/bin/env python3
"""Where all the Milk projects are, in one look.

    python3 scripts/projects.py

For each one: the version in the source and the newest release, what changed on main
since then, the checks of main, the open pull requests with their checks, how far a
follower is behind MilkFlint4, and what runs or waits on the PC. It only reads.
"""

from __future__ import annotations

import base64
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor

OWNER = "REFFIXX"
FIRST = "MilkFlint4"
FOLLOWERS = ("MilkFlint2", "MilkBerylAX")
PROJECTS = (FIRST, *FOLLOWERS, "MilkUI")


def gh(path: str) -> object:
    """The answer of GitHub, or None when it is not there."""
    run = subprocess.run(["gh", "api", path], capture_output=True, text=True)
    return json.loads(run.stdout) if run.returncode == 0 else None


def file(repo: str, path: str) -> str:
    found = gh(f"repos/{OWNER}/{repo}/contents/{path}")
    return base64.b64decode(found["content"]).decode() if found else ""


def checks(repo: str, commit: str) -> str:
    """One word for all the checks of a commit."""
    newest = {}
    for run in (gh(f"repos/{OWNER}/{repo}/commits/{commit}/check-runs?per_page=100") or {}).get("check_runs", []):
        newest.setdefault(run["name"], run)
    bad = sorted(name for name, run in newest.items() if run["conclusion"] in {"failure", "timed_out", "startup_failure"})
    if bad:
        return f"FAILED: {', '.join(bad)}"
    if any(run["status"] != "completed" for run in newest.values()):
        return "running"
    if any(run["conclusion"] == "cancelled" for run in newest.values()):
        return "stopped before the end"
    return "green" if newest else "no checks"


def project(repo: str) -> list[str]:
    releases = gh(f"repos/{OWNER}/{repo}/releases?per_page=1") or []
    tag = releases[0]["tag_name"] if releases else None
    version = re.search(r'^CONFIG_VERSION_NUMBER="(.+)"', file(repo, "milkflint/diffconfig"), re.M)
    out = [f"{repo}  {tag or 'no release yet'}" + (f"  (source: {version[1]})" if version and f"v{version[1]}" != tag else "")]
    if tag and (since := gh(f"repos/{OWNER}/{repo}/compare/{tag}...main")):
        out.append(f"  main: {since['ahead_by']} commits after {tag}, {checks(repo, 'main')}")
    else:
        out.append(f"  main: {checks(repo, 'main')}")
    if repo in FOLLOWERS and (state := file(repo, "milkflint/milkflint4-sync.json")):
        commit = json.loads(state)["commit"]
        behind = gh(f"repos/{OWNER}/{FIRST}/compare/{commit}...main")
        text = "a commit that is not there" if behind is None else "up to date" if behind["ahead_by"] == 0 else f"{behind['ahead_by']} commits behind"
        out.append(f"  against {FIRST}: {text}" + (", and it has some that are not on main there yet" if behind and behind["behind_by"] else ""))
    for pull in gh(f"repos/{OWNER}/{repo}/pulls?state=open&per_page=50") or []:
        draft = " (draft)" if pull["draft"] else ""
        out.append(f"  pull request {pull['number']}{draft} by {pull['user']['login']}: {pull['title'][:70]}, {checks(repo, pull['head']['sha'])}")
    for state in ("in_progress", "queued", "pending"):
        for run in (gh(f"repos/{OWNER}/{repo}/actions/runs?status={state}&per_page=20") or {}).get("workflow_runs", []):
            out.append(f"  {'runs' if state == 'in_progress' else 'waits'}: {run['name']} for {run['head_branch']}")
    return out


def main() -> None:
    with ThreadPoolExecutor() as pool:
        for lines in pool.map(project, PROJECTS):
            print("\n".join(lines), end="\n\n")


if __name__ == "__main__":
    main()
