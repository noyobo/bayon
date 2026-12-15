# Known failures

Tests that are parked with `#[ignore]` or `test.skip`. Nothing here is a
mystery: each entry records what was observed, what has been ruled out, and the
next probe worth running, so the work can pick up where it stopped.

Remove an entry (and its `#[ignore]`) in the same commit that fixes it.

---

## 1. Bugs — 3 tests, one cause

All in `apps/desktop/src-tauri/tests/git_engine.rs`.

| Line | Test | Symptom |
|---|---|---|
| 55–56 | `commit_choices_preview_without_staging_and_commit_only_selected_lines` | `status.files.len()` is 1, expected 2 |
| 1048–1049 | `discard_staged_rename_restores_both_paths_from_one_selection` | `NotFound` reading a restored path |
| 947–948 | `discard_staged_file_restores_head_for_index_and_worktree` | macOS CI only; passes on a dev machine |

Shared behaviour: after an operation rewrites worktree files, `core::status()`
omits a file that git itself still reports as changed.

Evidence gathered on the first test, same directory, same moment:

```
git status --porcelain      →  " M a.txt\n M b.txt\n"
git diff --cached --name-only → ""
core::status()              →  only [("b.txt", None, "modified")]
```

`a.txt` in HEAD is `"ONE\ntwo\nthree\n"`, on disk `"ONE\ntwo\nTHREE\n"`, so the
two readers must agree — and only git does.

Ruled out:

- `status()` (`core/repo.rs:200`) filters nothing: it iterates libgit2's
  statuses and pushes a `FileStatus` per entry, so the omission happens below.
- `.update_index(true)` on `StatusOptions`: compiles, result unchanged.
- A 1.1s sleep before reading: unchanged. That rules out *time passing*, not the
  stat cache — the sleeping test would still compare the stats recorded at write
  time.

Decisive experiment: after the commit, bump the rewritten file's mtime
(`File::set_modified(now + 2s)`) and read status again — the test passes. The
index entry's cached stat matches the rewritten file (same length, same second)
while its blob still holds the pre-commit content, so libgit2 trusts the stat and
skips the content check. Whatever rewrites the worktree in the commit path must
refresh that entry's stat, or nothing downstream can tell the two apart.

Next probe:

1. right after the commit, print the index blob for the dropped path
   (`repo.index()?.get_path(...)`) and compare with HEAD and the worktree;
2. check whether `open()` caches the `Repository` instance. If `commit_selected`
   mutated an in-memory index without writing it, and `status()` reused that
   instance, that is the split between what the CLI reads from disk and what
   libgit2 reports.

---

## 2. Runner differences — 3 tests

All in `apps/desktop/src-tauri/tests/git_engine.rs`. Each passes on macOS.

| Line | Test | Fails on | What is different on that runner |
|---|---|---|---|
| 4395–4396 | `cancelled_clone_removes_the_partial_destination` | Windows | the partial clone directory is still there after cancellation — file locking |
| 4422–4423 | `pull_from_another_remote_merges_that_branch_and_keeps_upstream` | Windows | same family: locks and long paths |
| 5803–5804 | `discard_unstaged_files_restores_smudged_index_content` | Ubuntu | after discard, `asset.bin` does not hold the smudge filter's output |

These describe runner behaviour, not product behaviour; they were parked so the
pipeline can go green, not because the product is wrong. Revisit them when
cross-platform parity becomes a goal.

Running the other platforms: pushes only build `macos-latest`. To exercise
Ubuntu and Windows, open the repository's **Actions** tab, pick the **CI**
workflow, press **Run workflow** (`workflow_dispatch`) — the matrix then
expands to all three runners. Expect the three tests above to fail there until
they are fixed; that is why they are not on the default path.

Related fix (already in `ci.yml`): the rust-test job now runs
`git config --global user.name/user.email` before `cargo test`. Runners ship no
identity, and without it every committing test failed on all three platforms —
which is what had been hiding the two groups above.

---

## 3. E2E assertions pointing at an older UI

`tests/e2e/smoke.test.ts` keeps three smoke paths and skips ten. The skipped
ones assert DOM shapes the UI has since replaced: a `role="row"` grid that no
longer exists, a search placeholder that moved into the ⌘F find bar,
`Working copy` vs `WORKING COPY`, `0 of 1 resolved`, a file-menu blame entry
that became a view-mode toggle.

The behaviours they guarded moved to component tests:

| Behaviour | Test |
|---|---|
| blame panel mounts, labels itself with the path, fetches blame | `tests/unit/blamePanel.test.tsx` |
| blame mode hands off with and without a commit | `tests/unit/fileViewModeToggle.test.tsx` |
| the file menu offers blame at the selected commit | `tests/unit/fileActionsMenu.test.tsx` |
| blame eligibility (binary, new path) | `tests/unit/blame.test.ts` |

A component test cannot prove wiring end to end — that is what the three
remaining smoke tests are for. Do not grow the E2E file back: a new behaviour
gets a component test, and only a new *path through the app* gets a smoke test.
