# LinkWRT build notes

`CLAUDE.md` has the rules that come first: where to push, names of files, versions, releases, and the routers.

## How this repository is laid out

- `targets/<board>/` has what only that router needs: `diffconfig` (packages and version), `router.json` (what the hardware has), and `boot-policy.txt`. All else is shared: the UI in `milkflint/ui`, router packages in `package/milkflint`. `LINKWRT_BOARD` tells a script or the UI build which router (default `gl-be14000`).
- Routers move in one at a time, each after the owner's yes. Today: **gl-be14000**. Add its files to `FILES` in `scripts/linkwrt.py`.
- The version is the same in every `diffconfig`: `python3 scripts/release-prep.py --bump X.Y.Z`. Notes: `docs/RELEASE-X.Y.Z.md`. A beta uses the notes of its release.
- `.github/workflows/build.yml` builds each router on the owner's PC, one after another, in `~/linkwrt-build/<board>` with `~/linkwrt-cache`. Never edit or build there by hand, and never use the folders of the older repositories (`~/openwrt-*`). A push to `main` makes artifacts. A tag makes a release, with all routers or not at all.
- `build-firmware.yml` holds the steps that build.yml runs by their names (`scripts/workflow-step.py`). It cannot publish.
- `scripts/linkwrt.py` has the guards: `source` (the updater looks only here), `collect` and `release` (names of files, `sha256sums.txt`), `tag`.
- Names on the router stay `milkflint` (settings, folders, packages, ubus). Saved text stays too: `[MilkFlint]` filter lists, `(MilkFlint)` rules and clients, `# MilkFlint USB shares`, the default mesh name. Changing one of those needs a migration and an upgrade test.
- Until LinkWRT has a release, the VM test upgrades from the commit in `milkflint/vm-tests/upgrade-from.txt` (MilkFlint4 3.2.13).
- The default theme is `milkflint/ui/src/theme/themes/link.ts`, and for LuCI `files/luci-footstrap/cascade.css`. Monokai milk stays selectable.

## Find out which flow applies

Run `gh repo view REFFIXX/LinkWRT --json viewerPermission --jq .viewerPermission` before you change files.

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
- Preserve the hardware boundaries of each router, keep-settings upgrades, held core pins, and pinned feeds. Keep board-specific changes explicit. See [development and testing](docs/DEVELOPMENT.md) before touching shared UCI settings, board behavior, router packages, or CI.
- The same source also builds LinkUI for stock OpenWrt. Review changes that can affect stock routers automatically and update `milkflint/milkui/reviewed.txt` as documented. See [project decisions](docs/DECISIONS.md).
- Firmware image builds run in GitHub Actions. Keep public PR workflows on GitHub-hosted runners and leave the owner's persistent build tree to CI. The owner authorizes firmware releases separately from PR merges.
