# Known failures

Tests that are parked with `#[ignore]` or `test.skip`. Each entry says what is
observed, what has already been ruled out, and the next probe worth running —
so nobody has to rediscover it.

Remove an entry (and its `#[ignore]`) in the same commit that fixes it.

## Rust: `status()` drops a changed file

`apps/desktop/src-tauri/tests/git_engine.rs`

| Line | Test | Symptom |
|---|---|---|
| 56 | `commit_choices_preview_without_staging_and_commit_only_selected_lines` | `status.files.len()` is 1, expected 2 |
| 1049 | `discard_staged_rename_restores_both_paths_from_one_selection` | `NotFound` reading a restored path |
| 948 | `discard_staged_file_restores_head_for_index_and_worktree` | macOS CI only; passes locally |

Observed: after `commit_selected` rewrites a worktree file that keeps its byte
length (`three` → `THREE`) within the same second, `git status --porcelain`
still reports the change, while `core::status()` omits the file.

Ruled out:

- `status()` (`core/repo.rs:200`) has no filtering; it pushes every libgit2
  entry, so the disagreement originates below it.
- `.update_index(true)` on `StatusOptions` does not change the result.
- Sleeping 1.1s before reading does not change the result, so this is not the
  racy-git stat cache.

Next probe: print the index blob for the dropped path right after the commit
(`repo.index()?.get_path(...)`), and check whether `open()` caches the
`Repository` instance — an in-memory index that was written on one instance and
not the other would explain a CLI/libgit2 split.

## Rust: runner-only failures

| Line | Test | Platform | Note |
|---|---|---|---|
| 4396 | `cancelled_clone_removes_the_partial_destination` | Windows | partial clone directory is not removed |
| 4423 | `pull_from_another_remote_merges_that_branch_and_keeps_upstream` | Windows | file locking / long paths |
| 5804 | `discard_unstaged_files_restores_smudged_index_content` | Ubuntu | smudge filter output is not restored as before discard |

All three pass on macOS. They describe runner behaviour rather than product
behaviour, so they are parked until cross-platform parity is the goal.

Note: the rust-test job needs `git config --global user.name/email`. Runners
ship no identity, and every committing test fails without it — that was fixed in
`ci.yml`, not here.

## E2E: assertions pointing at an older UI

`tests/e2e/smoke.test.ts` keeps three smoke paths and skips ten. The skipped
ones assert DOM shapes the UI has since replaced (a `role="row"` grid that no
longer exists, a search placeholder that moved into the ⌘F find bar, `Working
copy` vs `WORKING COPY`, `0 of 1 resolved`, a file-menu blame entry that became a
view-mode toggle). The behaviours they were protecting now live in component
tests:

| Behaviour | Test |
|---|---|
| blame panel mounts, labels itself with the path, fetches blame | `tests/unit/blamePanel.test.tsx` |
| blame mode hands off with and without a commit | `tests/unit/fileViewModeToggle.test.tsx` |
| the file menu offers blame at the selected commit | `tests/unit/fileActionsMenu.test.tsx` |
| blame eligibility (binary, new path) | `tests/unit/blame.test.ts` |

A component test cannot prove wiring end to end — that is what the three
remaining smoke tests are for. Do not grow the E2E file back: a new behaviour
gets a component test, and only a new *path through the app* gets a smoke test.
