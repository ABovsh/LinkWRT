#!/usr/bin/env python3
"""Publish MilkUI in REFFIXX/MilkUI, for the routers of other people.

    python3 milkflint/milkui/release.py [--publish] [--apk PATH-OF-APK]

Without --publish it makes everything in milkflint/milkui/out and shows what would go out.
It publishes only what milkui.yml tested: this commit, with a green run, and nothing changed.

  branch apk    the source of the routers: the packages, their signed list, and install.sh
  release v*    the same package, for the people who like to look first. 0.x is a pre-release.

The private key is only on the owner's PC: ~/.config/milkui/key.pem. Routers trust nothing
else, so keep a copy of it in a safe place. It never goes into a repository or a log.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REPO = "REFFIXX/MilkUI"
KEY = Path.home() / ".config/milkui/key.pem"
KEEP = 3  # versions in the source, for a router whose list is a day old
sys.path.insert(0, str(HERE))
import build  # noqa: E402


def run(*command: str, cwd: Path = ROOT) -> str:
    return subprocess.run(command, cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def why_not(version: str) -> list[str]:
    """What is not ready."""
    out = []
    if run("git", "status", "--porcelain", "--untracked-files=no"):
        out.append("there are changes that are not committed")
    commit = run("git", "rev-parse", "HEAD")
    runs = json.loads(run("gh", "run", "list", "-R", "REFFIXX/MilkFlint4", "--workflow", "milkui.yml", "--commit", commit, "--json", "conclusion"))
    if not any(r["conclusion"] == "success" for r in runs):
        out.append(f"milkui.yml has no green run for {commit[:12]}")
    if not (HERE / f"notes/{version}.md").is_file():
        out.append(f"notes/{version}.md is missing")
    if not KEY.is_file() or KEY.stat().st_mode & 0o077:
        out.append(f"{KEY} is missing, or other people of this PC can read it")
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--publish", action="store_true")
    parser.add_argument("--apk", default="docker")
    options = parser.parse_args()
    full = build.VERSION
    version = re.sub(r"_(alpha|beta|rc)", r"-\1", full.split("-r")[0])
    problems = why_not(version)
    for problem in problems:
        print(f"not ready: {problem}")
    if problems and options.publish:
        return 1

    out = HERE / "out"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    with tempfile.TemporaryDirectory(prefix="milkui-release-") as folder:
        source = Path(folder) / "source"
        run("gh", "repo", "clone", REPO, str(source), "--", "-q")
        there = subprocess.run(["git", "checkout", "-q", "apk"], cwd=source, capture_output=True).returncode == 0
        if there:
            if (source / f"milkui-{full}.apk").exists():
                print(f"not ready: {full} is out already. Change milkflint/milkui/version")
                return 1
            # the older versions stay for a while; the newest ones by the time of their commit
            old = sorted(source.glob("milkui-*.apk"), key=lambda p: int(run("git", "log", "-1", "--format=%ct", "--", p.name, cwd=source)))
            for package in old[-(KEEP - 1) :]:
                shutil.copy(package, out)
        run(sys.executable, str(HERE / "build.py"), "--apk", options.apk, "--key", str(KEY), "--out", str(out))
        (out / "packages-first.adb").unlink(missing_ok=True)  # only for the test of an update
        print("\n".join(sorted(p.name for p in out.iterdir())))
        if not options.publish:
            return 0
        if not there:
            run("git", "checkout", "-q", "--orphan", "apk", cwd=source)
        run("git", "rm", "-q", "-r", "--ignore-unmatch", "-f", ".", cwd=source)
        for file in out.iterdir():
            shutil.copy(file, source)
        (source / "README.md").write_text(f"The source of the MilkUI package for OpenWrt. How to install it: https://github.com/{REPO}\n")
        run("git", "add", "-A", cwd=source)
        run("git", "commit", "-q", "-m", f"MilkUI {version}", cwd=source)
        run("git", "push", "-q", "origin", "apk", cwd=source)
        extra = ["--prerelease"] if version.startswith("0.") else []
        print(run("gh", "release", "create", f"v{version}", "-R", REPO, "--target", "main", "--title", f"MilkUI {version}", "--notes-file", str(HERE / f"notes/{version}.md"), *extra, str(out / f"milkui-{full}.apk"), str(out / "install.sh")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
