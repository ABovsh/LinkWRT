# MilkFlint4 agent instructions

MilkFlint4 is OpenWrt firmware for the **GL.iNet GL-BE14000 (Flint 4)**. The React UI lives in `milkflint/ui`, router packages in `package/milkflint`, and the board profile and version in `milkflint/router.json` and `milkflint/diffconfig`.

## Find out which flow applies

Run `gh repo view REFFIXX/MilkFlint4 --json viewerPermission --jq .viewerPermission` before you change files.

- **`WRITE`, `MAINTAIN` or `ADMIN`:** you work for a collaborator. Follow the collaborator flow below.
- **Other results:** you work for an outside contributor. Follow [CONTRIBUTING.md](CONTRIBUTING.md). A tracking issue is not necessary.
- **`gh` is missing or not signed in:** ask the person which one applies.

## Collaborator flow

GitHub issues are the shared record. Your own to-do list, memory, or plan file does not replace them. Read-only reviews and proposals do not need an issue.

1. **Before the first edit:** search for an issue and reuse it, or create one. Set its type, one `board:` label, and the human as assignee. Verify that it is on the board.
2. **When work starts, stops, or goes to review:** set the board status. Write the blocker or the next step on the issue.
3. **When you open a PR:** assign the human and link the issue. Use `Fixes #N` only if the merge completes the issue. If not, use `Part of #N`.
4. **Before you say that the work is done:** read the issue and its board entry again. Verify the assignee, label, status, and PR link. Give the person the issue link.

The commands, labels, and boards are in the [maintainer workflow](docs/MAINTAINER-WORKFLOW.md). Use native sub-issues for work that another person could pick up. If you cannot write to GitHub, give the person the issue text and say that the work is not tracked yet.

## Check before changing or shipping

- Check the working tree, current GitHub `main`, and the relevant release before editing. Preserve existing work.
- Run `python3 scripts/check-milkflint.py` at the repo root. For UI changes, also run `pnpm check` in `milkflint/ui` with Node ^24.11 and Playwright Chromium. Keep each affected page's VM coverage and make the matching router-side behavior testable.
- Preserve GL-BE14000 hardware boundaries, keep-settings upgrades, held core pins, and pinned feeds. Keep board-specific changes explicit. See [development and testing](docs/DEVELOPMENT.md) before touching shared UCI settings, board behavior, router packages, or CI.
- The same source also builds MilkUI for stock OpenWrt. Review changes that can affect stock routers automatically and update `milkflint/milkui/reviewed.txt` as documented. See [project decisions](docs/DECISIONS.md).
- Firmware image builds run in GitHub Actions. Keep public PR workflows on GitHub-hosted runners and leave the owner's persistent build tree to CI. The owner authorizes firmware releases separately from PR merges.
