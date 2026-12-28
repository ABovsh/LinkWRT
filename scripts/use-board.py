#!/usr/bin/env python3
"""Makes this tree the tree of one router, before its feeds and its configuration.

  LINKWRT_BOARD=gl-mt6000 python3 scripts/use-board.py

The source is the same for every router. What only some of them get is in
targets/overlays/<name>/ (kernel patches, say): router.json names its overlays, and says what it has. The
packed UI has every page, and here it is told what this router lacks, so its menu leaves those
pages out from the first moment. Only for a tree that is thrown away or checked out again
(scripts in .github/workflows and milkflint/vm-tests/build-images.sh), never for your own.
"""
import json
import os
import re
import shutil
import sys
from pathlib import Path

INDEX = "package/milkflint/milkflint-ui/htdocs/index.html"


def lacks(router: dict) -> list[str]:
    return [*([] if router["wifi"] else ["wifi"]), *([] if router["screen"] else ["display"])]


def stamp(html: str, missing: list[str]) -> str:
    out, n = re.subn(r"<html\b([^>]*?)(?: data-lacks=\"[^\"]*\")?>", lambda m: f'<html{m[1]} data-lacks="{" ".join(missing)}">', html, count=1)
    if n != 1:
        raise SystemExit(f"::error::{INDEX} has no <html>")
    return out


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    target = root / "targets" / os.environ["LINKWRT_BOARD"]
    router = json.loads((target / "router.json").read_text())
    for name in router.get("overlays", []):
        overlay = root / "targets/overlays" / name
        if not overlay.is_dir():
            raise SystemExit(f"::error::{target.name} asks for the overlay {name}, and there is none")
        for file in sorted(f for f in overlay.rglob("*") if f.is_file()):
            to = root / file.relative_to(overlay)
            if to.exists() and to.read_bytes() != file.read_bytes():
                raise SystemExit(f"::error::{to.relative_to(root)} is in the shared source too, so {file.relative_to(root)} would hide it")
            to.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(file, to)
            print(f"{target.name}: {to.relative_to(root)}")
    index = root / INDEX
    index.write_text(stamp(index.read_text(), lacks(router)))
    print(f"{target.name}: without {' and '.join(lacks(router)) or 'nothing'}")


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        one = stamp('<!doctype html>\n<html lang="en">\n', ["display"])
        ok = one.splitlines()[1] == '<html lang="en" data-lacks="display">' and stamp(one, []).splitlines()[1] == '<html lang="en" data-lacks="">'
        print("use-board: self-test", "ok" if ok else "FAILED")
        sys.exit(not ok)
    main()
