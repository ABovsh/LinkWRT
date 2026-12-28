#!/usr/bin/env python3
"""Publish LinkUI in REFFIXX/LinkUI, for the routers of other people.

    python3 milkflint/milkui/release.py --tested FOLDER     note that the package in FOLDER passed tests/run.py
    python3 milkflint/milkui/release.py [--apk PATH-OF-APK]  make everything, and show what would go out
    python3 milkflint/milkui/release.py --publish            only when the owner says so, and only when the repository is public
    python3 milkflint/milkui/release.py --bridge             the same package for the routers that have MilkUI

It publishes only a package that was tested: the build gives the same file each time, so
its checksum is in tested.txt, or nothing goes out.

  branch apk    the source of the routers: the packages, their signed list, and install.sh
  release v*    the same package, for the people who like to look first. A beta is a pre-release.

A router with MilkUI looks in REFFIXX/MilkUI. --bridge puts the package there as an update; from
then on the router looks in REFFIXX/LinkUI. That is a write to an old repository: ask the owner first.

The private key is only on the owner's PC: ~/.config/milkui/key.pem. Routers trust nothing
else, so keep a copy of it in a safe place. It never goes into a repository or a log.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REPO = "REFFIXX/LinkUI"
OLD_REPO = "REFFIXX/MilkUI"
TESTED = HERE / "tested.txt"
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
    if not (HERE / f"notes/{version}.md").is_file():
        out.append(f"notes/{version}.md is missing")
    if not KEY.is_file() or KEY.stat().st_mode & 0o077:
        out.append(f"{KEY} is missing, or other people of this PC can read it")
    return out


def checksum(file: Path) -> str:
    return hashlib.sha256(file.read_bytes()).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tested", type=Path)
    what = parser.add_mutually_exclusive_group()
    what.add_argument("--publish", action="store_true")
    what.add_argument("--bridge", action="store_true")
    parser.add_argument("--apk", default="docker")
    options = parser.parse_args()
    full = build.VERSION
    if options.tested:
        TESTED.write_text(f"{checksum(options.tested / f'milkui-{full}.apk')}  milkui-{full}.apk\n")
        return 0
    version = re.sub(r"_(alpha|beta|rc)", r"-\1", full.split("-r")[0])
    repo = OLD_REPO if options.bridge else REPO
    going = options.publish or options.bridge
    problems = why_not(version)
    with tempfile.TemporaryDirectory(prefix="linkui-tested-") as folder:
        run(sys.executable, str(HERE / "build.py"), "--apk", options.apk, "--out", folder)
        if checksum(Path(folder) / f"milkui-{full}.apk") not in (TESTED.read_text() if TESTED.is_file() else ""):
            problems.append("this package is not the one that was tested: run tests/run.py, then --tested")
    if going and run("gh", "repo", "view", REPO, "--json", "visibility", "-q", ".visibility") != "PUBLIC":
        problems.append(f"{REPO} is not public, so no router can read it")
    if options.bridge and not run("gh", "release", "list", "-R", REPO, "--json", "tagName", "-q", f'.[]|select(.tagName=="v{version}")|.tagName'):
        problems.append(f"{version} is not out in {REPO} yet")
    for problem in problems:
        print(f"not ready: {problem}")
    if problems and going:
        return 1

    out = HERE / "out"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    with tempfile.TemporaryDirectory(prefix="milkui-release-") as folder:
        source = Path(folder) / "source"
        run("gh", "repo", "clone", repo, str(source), "--", "-q")
        there = subprocess.run(["git", "checkout", "-q", "apk"], cwd=source, capture_output=True).returncode == 0
        if there:
            if (source / f"milkui-{full}.apk").exists():
                print(f"not ready: {full} is out already. Change milkflint/milkui/version")
                return 1
            # the newest of the older versions stay for a while
            old = sorted(source.glob("milkui-*.apk"), key=lambda p: build.age(p.name))
            for package in old[-(KEEP - 1) :]:
                shutil.copy(package, out)
        run(sys.executable, str(HERE / "build.py"), "--apk", options.apk, "--key", str(KEY), "--out", str(out))
        (out / "packages-first.adb").unlink(missing_ok=True)  # only for the test of an update
        print("\n".join(sorted(p.name for p in out.iterdir())))
        if not going:
            return 0
        if not there:
            run("git", "checkout", "-q", "--orphan", "apk", cwd=source)
        run("git", "rm", "-q", "-r", "--ignore-unmatch", "-f", ".", cwd=source)
        for file in out.iterdir():
            shutil.copy(file, source)
        (source / "README.md").write_text(f"The source of the LinkUI package for OpenWrt. How to install it: https://github.com/{REPO}\n")
        run("git", "add", "-A", cwd=source)
        run("git", "commit", "-q", "-m", f"LinkUI {version}", cwd=source)
        run("git", "push", "-q", "origin", "apk", cwd=source)
        if options.bridge:
            return 0
        extra = ["--prerelease"] if "-" in version else []
        print(run("gh", "release", "create", f"v{version}", "-R", REPO, "--target", "main", "--title", f"LinkUI {version}", "--notes-file", str(HERE / f"notes/{version}.md"), *extra, str(out / f"milkui-{full}.apk"), str(out / "install.sh")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
