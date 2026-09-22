---
name: bayon-fix
description: >-
  Bayon bug that originated in upstream (cheat2001/angkorgit). Requires a
  this-repo issue first. Use when the user says /bayon-fix, or the defect
  is an engine/behavior problem that already existed upstream — not leftover
  from unpushed fork work.
disable-model-invocation: true
---

# Bayon fix

Issue first. Then code. Commits `(#N)`.

Unpushed fork work we introduced is **not a bug** → `/bayon-hotfix`. No ticket.

## Issue

1. Search open+closed. Hit → comment (or reopen). Never a second ticket.
2. Miss → draft the ticket and **ask the user before running `gh issue create`** (`bayon-ship-gate`). On the go-ahead: English `fix:` title, labels `bug` + domain + **`upstream`** + `unpushed`. Declined → code without a ticket, commit without `(#N)`.
3. File the upstream discussion via `angkorgit-issue` when ready; this-repo issue stays the fork-side record.
4. Body ends with:

```
> Co-authored-by: Cursor <cursoragent@cursor.com>
```

Then follow `angkorgit-workflow` **Bug** (root cause, failing unit test, shared function). `angkorgit-frontend` / `angkorgit-engine` as needed.

Commit: `fix: <description> (#N)`.
