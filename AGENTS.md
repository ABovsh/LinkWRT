# MilkFlint4 agent instructions

MilkFlint4 is OpenWrt firmware for the **GL.iNet GL-BE14000 (Flint 4)**. The React UI lives in `milkflint/ui`, router packages in `package/milkflint`, and the board profile and version in `milkflint/router.json` and `milkflint/diffconfig`.

## Maintainer-directed work

Use [GitHub CLI issues](https://cli.github.com/manual/gh_issue) and [projects](https://cli.github.com/manual/gh_project) for maintainer task tracking. Keep the full plan on the issue and use native sub-issues for separately actionable work. When implementing for a maintainer, find or open the issue first. Classify it, assign the responsible human maintainer, and link the PR. Use a parent issue and independently actionable GitHub sub-issues for larger features or refactors. Keep status and handoffs on those issues so the next person or agent can resume. Follow the [maintainer workflow](docs/MAINTAINER-WORKFLOW.md) for routing, release planning, and assignments. This workflow applies to maintainer-directed implementation. Read-only reviews, proposals, and outside contributions can proceed without creating tracking issues.

## Check before changing or shipping

- Check the working tree, current GitHub `main`, and the relevant release before editing. Preserve existing work.
- Run `python3 scripts/check-milkflint.py` at the repo root. For UI changes, also run `pnpm check` in `milkflint/ui` with Node ^24.11 and Playwright Chromium. Keep each affected page's VM coverage and make the matching router-side behavior testable.
- Preserve GL-BE14000 hardware boundaries, keep-settings upgrades, held core pins, and pinned feeds. Keep board-specific changes explicit. See [development and testing](docs/DEVELOPMENT.md) before touching shared UCI settings, board behavior, router packages, or CI.
- The same source also builds MilkUI for stock OpenWrt. Review changes that can affect stock routers automatically and update `milkflint/milkui/reviewed.txt` as documented. See [project decisions](docs/DECISIONS.md).
- Firmware image builds run in GitHub Actions. Keep public PR workflows on GitHub-hosted runners and leave the owner's persistent build tree to CI. The owner authorizes firmware releases separately from PR merges.
