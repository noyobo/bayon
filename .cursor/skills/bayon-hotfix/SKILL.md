---
name: bayon-hotfix
description: >-
  Bayon unpushed correction: not a bug, no GitHub issue, rewrite the local
  commit. Use when the user says /bayon-hotfix, or the change is leftover
  chrome / a follow-up on work that has not been pushed (e.g. Fetch tags in
  the wrong menu).
disable-model-invocation: true
---

# Bayon hotfix

Unpushed work on this fork is still ours. Correcting it is **not a bug fix**. No tracker issue.

## Do not

- `gh issue create` / GitHub `issue_write` create
- Call it a `fix:` bug and hang a new `(#N)` on it
- Treat an upstream-originated defect as this — that is `/bayon-fix`

## Do

1. Already-open ticket clearly covers this → fold in, keep `(#N)`. Otherwise **no ticket**.
2. Grep. Patch the shared place.
3. UI → `angkorgit-frontend`. Engine → `angkorgit-engine`. Rest → `angkorgit-workflow` except **Issue first**.
4. Unit pin if there is structure to lock. No new E2E.
5. User-facing? `CHANGELOG.md` — no `(#N)` unless folded.
6. **Rewrite the unpushed commit** (amend the tree/message) rather than adding a new `fix:` commit. Only `git commit --amend` when the user asked to land it this turn, HEAD is ours, and the branch has not been pushed. If it is already on the remote, a small non-`fix:` commit with no `(#N)`.

Then stop. Do not run the test suite (`you-test-not-the-agent`).
