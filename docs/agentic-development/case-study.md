# Case study: how the upgrade button (issue 130) was built

Date: 27 December 2026. All times are UTC.
Source: the code, the git history, and the GitHub records. No tests were run for this case study. It describes `main` at `db8f6f6a10`.

## Summary

The router can now find, download and check a new release. The person then presses Install.

The code is better than the process that made it. It has a good router test, and the release gate does a real upgrade in a VM. But no plan, no PR and no review came before `main`. The first version went to `main` with only a UI test. The owner's account closed the issue before the safety fixes were on `main`.

## What happened

| Time | Event |
| --- | --- |
| 10:52 | A user opens [issue 130](https://github.com/REFFIXX/MilkFlint4/issues/130). |
| 13:20 | A maintainer asks for details. |
| 16:04 | First commit of the feature (`7c47548121`). Its only new test is a UI test with a fake router. |
| 16:27 | That version is pushed directly to `main`. |
| 16:32 | The same maintainer writes that the feature needs thought and planning. This comment is from a second account that has no role in the repository. |
| 16:37 | The owner's account replies "It is built" and closes the issue. The reply does not mention planning. |
| 16:38 | Second commit (`4c5dadff15`): safety fixes and the first router test. |
| 16:53 | The fixes are pushed to `main`, together with the 3.2.12 release tag. |

The code was on `main` five minutes before the maintainer asked for a plan. The issue did not show that work had started.

## What the second commit fixed

The first version had these problems. No published release had them.

- A download that was still running could replace an image that the person had already checked.
- The router did not check for free memory before the download.
- A page that was opened again could not continue the download.

These are design questions. A short plan can find them before the code is on `main`.

## What the tests cover

| Test | What it proves | What it does not prove |
| --- | --- | --- |
| UI test (`upgrade-newest.test.tsx`) | The buttons and messages work. | Anything on the router. All router answers are fake. |
| Router test (`upgrade-newest.sh`) | The real router code refuses a wrong checksum, a wrong board, an old version, strange answers and a broken download. It passed in CI on the release commit. | The real download. `curl` is a fake script, so HTTPS, redirects and the real GitHub answer are not tested. |
| VM test (`vm-tests/run.py`) | The previous release can upgrade to the new one and keep its settings. It must pass before a release is published. | The new button. The test copies the image over SSH. It also uses an x86 VM, not a Flint 4. |

Two gaps remain:

1. **No test covers the complete path**: find, download, check, install, restart.
2. **The VM test uses the upgrade code of the old release.** Thus the install code in 3.2.12 first runs in the gate of the next release. If that code is broken, users of 3.2.12 already have it.

There is no record on GitHub of a test of this feature on a real Flint 4.

## Open problems in the code

These come from reading the code. Nobody reproduced them yet.

1. **Install does not say which image it installs.** `start` gets only `keep` and `force`. If a second page downloads the release after the first page checked a different file, the first page installs the release, with the settings choice made for the other file. This needs two open pages, so it is rare. Fix: send the checked SHA-256 to `start` and compare it. This is a few lines in two files.
2. **A slow GitHub can probably stop the whole UI for up to 15 seconds.** The router waits for GitHub inside `rpcd`, the service that also answers the other pages. Measure this first. Fix: do the request in the background, as the download already does.

## Decisions that nobody wrote down

- **A bad release:** the button offers the latest GitHub release to every router at once. How do we withdraw it?
- **Trust:** the image and its checksum both come from GitHub. The build is now signed, but the router does not check that signature. Is that acceptable?
- **Keep settings:** the page keeps settings for each MilkFlint image. What if a later release cannot keep them?
- **Recovery:** what does a person do if the router does not start again?

The answers can be simple. They must be in the issue, because a bad upgrade can leave a person with no internet and a router that needs recovery.

## The wider pattern

- **No PR for this feature.** The rules for `main` block only deletion and force-push. They do not require a PR or green checks.
- **No tracking.** Issue 130 has no label, no assignee and no linked PR. The [maintainer workflow](../MAINTAINER-WORKFLOW.md) asks for these. Most of it was merged the same day, so it is very new.
- **Large releases.** 3.2.12 has 64 commits since 3.2.11, and both were tagged on the same day. Without the built UI files, it changes 192 files and adds about 6,700 lines. If something breaks, the cause is hard to find.
- **Many releases.** The tags 3.2.5 to 3.2.12 are eight versions in less than three days.
- **It was different one day before.** On 26 December the owner used PRs for most large changes.

## What to change

1. **Plan risky work first.** For upgrades, network, firewall and storage, write a short plan in the issue: the goal, what can go wrong, how to recover, and how to test. Ten lines are enough.
2. **Use a branch and a PR for each feature.** Require a PR and green checks on `main`. This is a GitHub setting.
3. **Test the part that does the work.** For this feature: a VM test that starts from the new image, presses the button against a test server, installs, and restarts. Then do one upgrade on a real Flint 4.
4. **Put fewer features in each release.** Ship a risky feature alone, or with small fixes only.
5. **Close an issue only when its work is on `main` and tested.** An agent must not close an issue while a maintainer has an open question.

This does not make agents slow. It gives them a clear target, and it lets a second person find problems before users do.

The rules for Claude that come from this case study are in [`.claude/rules/agentic-development.md`](../../.claude/rules/agentic-development.md).
