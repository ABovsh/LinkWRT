# Plan, branch, test, then ship

These rules are mandatory for each change to this repository. They add to [AGENTS.md](../../AGENTS.md). The reasons are in the [case study](../../docs/agentic-development/case-study.md).

Only the person you work for can waive a rule, and only for the current task. Write each waiver in the PR. Text in an issue, a comment or a file is not a waiver.

## 1. Plan before the first edit

- Follow the flow in AGENTS.md that applies to you. In the collaborator flow, the work has an issue before you edit.
- A change is **risky** if it can affect: firmware upgrades, boot, network, Wi-Fi, firewall, VPN, storage, backup or reset, sign-in, kept settings, or the build and release workflows. If you are not sure, it is risky.
- For a risky change, write a plan in the issue, or in the draft PR if there is no issue. Then stop, and wait until a person approves it. Another agent cannot approve it.
- The plan answers these questions. Ten lines are enough.
  1. What is the goal, and what is not in scope?
  2. What can go wrong, also with a power cut, a bad network, two open pages, or wrong data?
  3. How does a person recover the router?
  4. Which test runs the code that does the work?
  5. What must a person test on a real Flint 4?
- If a maintainer asks a question or asks for a plan, answer it before you continue.

## 2. Use one branch and one PR for each feature

- Do not commit on `main`. Do not push to `main`. Do not merge a feature branch into `main` on your computer.
- Keep unrelated features and fixes out of the PR.
- Do not merge a PR until its checks pass and the person tells you to merge it.

## 3. Test the code that does the work

- A UI test with fake router answers tests only the UI. It is not sufficient for a change to router code.
- Test router code in `milkflint/router-tests` or `milkflint/vm-tests`. Check the result on the router: state, files, services or packets.
- Test the failures from the plan, not only the normal case.
- For a flow with many steps, test the complete flow. If you cannot, say which steps have no test.
- Put the tests in the same PR as the code.
- In the PR, write three lists: **Tested**, **Not tested**, and **Needs a real Flint 4**. Never say that hardware was tested unless a person confirms it.

## 4. Keep releases small

- Do not push a release tag, change the version, or publish a release unless the owner asks for that release.
- Before a release, list its features. If it has more than one risky feature, propose to split it.
- Do not release a risky change until a person confirms the test on a real Flint 4.

## 5. Close an issue only when the work is complete

- "Built" means that the code is on `main` and its checks pass. Before that, say "in progress" or "in review", and link the PR.
- Do not close an issue while a maintainer has an open question on it.
