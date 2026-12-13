---
name: bayon-feat
description: >-
  Bayon feature: new product capability. Requires a this-repo issue first.
  Use when the user says /bayon-feat or wants a new feature.
disable-model-invocation: true
---

# Bayon feat

Issue first. Then code. Commits `(#N)`.

## Issue

1. Search open+closed: `gh issue list --state all --search "KEYWORDS"`. Hit → comment, do not open a second ticket.
2. Miss → draft the ticket and **ask the user before running `gh issue create`** (`bayon-ship-gate`). On the go-ahead: `noyobo/bayon`, English `feat:` title, labels `enhancement` + domain + `upstream`|`fork`. Declined → code without a ticket, commit without `(#N)`.
3. Body ends with:

```
> Co-authored-by: Cursor <cursoragent@cursor.com>
```

4. GitHub closes it from the PR: `Closes #N` in the PR that targets `main`. Landing on `dev` closes nothing; do not close by hand unless it shipped without a PR (then comment the commit).
5. Follow-up on this unpushed feature (wrong menu, leftover chrome) → `/bayon-hotfix`. Fold into the same commit. Do not open a `fix:` issue.

Then follow `angkorgit-workflow` **Feature** (grep, a11y, IPC, PaneHeader, unit test, CHANGELOG). `angkorgit-frontend` / `angkorgit-engine` as the layer needs.

Commit: `feat: <description> (#N)`.
