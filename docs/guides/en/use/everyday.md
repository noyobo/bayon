---
description: Open a repository, review changes, commit and sync with a remote.
---

# Daily workflow

## Open a repository

Choose a recent repository, use **Open repository** to select a local folder, or choose **Clone repository** and enter a remote URL.

## Commit a change

1. Save your edits in your editor and return to Working Copy.
2. Open a file and inspect its diff. Check only the changes that belong together.
3. Write a summary and commit. Check that any edits you left out are still listed.

## Sync and switch branches

Fetch to see new remote commits. Pull if your branch is behind, then push when ready. If authentication fails, check your SSH configuration or Git credentials.

Use the branch selector to switch branches. Review any prompt about local changes before proceeding.

## Resolve a conflict

Read the operation banner, open each conflicted file and compare both sides. Keep the desired changes or edit the result. Continue when all conflicts are resolved, or abort the operation if you need to start over.

## Inspect history

Open History, select a commit in the graph and choose a file to inspect its patch.

[Workspace basics](./concepts.md) · [Features](./index.md)
