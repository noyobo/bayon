# GitHub Desktop — Git command usage (research notes)

[中文](./github-desktop-git-zh.md)

> **Purpose**: Catalog how [GitHub Desktop](https://github.com/desktop/desktop) shells out to Git, so AngKorGit (libgit2 / Tauri) can borrow patterns later. Not an ADR — reference only.
>
> **Source tree**: local checkout `…/github/desktop`, primarily `app/src/lib/git/`. Re-verify against upstream if arguing behavior.
>
> **Captured**: 2026-09-14

---

## 1. Architecture

Desktop does **not** use libgit2 for product ops. It uses **[dugite](https://github.com/desktop/dugite)** (bundled Git binary).

| Layer | Behavior |
| --- | --- |
| Entry | `git(args, path, name, options?)` in `app/src/lib/git/core.ts` |
| Exec | dugite `exec` (buffered). `spawnGit` exists but has **no in-app callers** |
| Env (every call) | `TERM=dumb` + trampoline credential env + optional hooks / proxy / LFS progress |
| Errors | Whitelist via `successExitCodes` / `expectedErrors`; auth, conflicts, “not a repo” often expected |
| Progress | `--progress` + stderr parsers; LFS via `GIT_LFS_PROGRESS` temp file |
| Long path lists | **stdin + `-z`** (avoid Windows argv limits) |

`git()` wraps: default success set `{0}` → capture ≤256KB terminal for errors/UI → `withHooksEnv` → `withTrampolineEnv` → `GitPerf.measure` → dugite `exec`. Throws `GitError` unless exit/error is expected.

Public re-exports: `app/src/lib/git/index.ts`.

---

## 2. Scenario → command map

### Daily refresh

| Scenario | Command pattern | Notes |
| --- | --- | --- |
| Changes / conflict refresh | `status --porcelain=2 -z --branch` (± `--untracked-files=all`, `--no-optional-locks`) | Exit 128 → missing repo; plus `.git/*_HEAD` / rebase / cherry-pick files |
| History graph | `log` + custom NUL format (`git-delimiter-parser`) | `--no-show-signature --no-color` |
| Branch list | `for-each-ref` / `branch` with format args | `refs/heads` + `refs/remotes` |
| Ahead / behind | `rev-list --left-right --count <range>` | Badge counts |

### Diff / staging

| Scenario | Command pattern | Notes |
| --- | --- | --- |
| Commit / WD / range diff | `diff` / `log … --patch-with-raw -z` | WD always `--no-ext-diff` |
| Untracked file | `diff --no-index -- /dev/null <path>` | Success 0\|1 |
| Selective stage | `update-index -z --stdin` (± `--add` / `--remove` / `--force-remove`) | Rebuild index from UI selection |
| Line-level stage / discard | `apply --cached|--… --unidiff-zero --whitespace=nowarn -` | Generated patch on stdin |
| Discard paths | `checkout-index -f -u -q --stdin -z` or `checkout HEAD -- paths` | Stdin for bulk |
| Staged vs HEAD | `diff-index --cached --name-status --no-renames -z HEAD` | Fallback NullTree SHA if unborn |
| Leftover markers | `diff --check` | Success 0\|2 |
| Blob / conflict stages | `show <commitish>:<path>` (buffer); stages `:2` / `:3` | Images / binary |

### Network

| Scenario | Command pattern | Notes |
| --- | --- | --- |
| Fetch | `fetch ±--progress --prune --recurse-submodules=on-demand <remote>` | Auth + proxy env |
| FF local tracking after fetch | `fetch . --show-forced-updates --no-write-fetch-head --stdin` | stdin `upstream:ref` lines; `GIT_REFLOG_ACTION=pull` |
| Push | `push <remote> <refspec> ±--set-upstream ±--force-with-lease ±--progress` | `interceptHooks: ['pre-push']`; LFS progress |
| Pull | `[-c rebase.backend=merge] pull ±--ff --recurse-submodules ±--progress` | Only inject `--ff` if `pull.ff` unset |
| Clone | `[-c init.defaultBranch=…] clone --recursive ±-b … -- <url> <path>` | `GIT_CLONE_PROTECTION_ACTIVE=false` |
| Tags to push | `push --dry-run --porcelain --follow-tags --no-verify` | Network dry-run, not local guess |

### Branch / commit / stash

| Scenario | Command pattern | Notes |
| --- | --- | --- |
| Switch / create from remote | `checkout ±--progress <name> ±-b <local>` | Then `submodule update` |
| Detached commit | `checkout <sha>` | |
| Conflict ours/theirs | `checkout --ours\|--theirs -- <path>` then `add` / `rm` | UI maps labels carefully during rebase |
| Commit / amend | `commit -F -` (± `--amend` `--no-verify` `--signoff` `--allow-empty`) | **Always** unstage-all → stage selection first |
| Merge commit finish | `commit --no-edit --cleanup=strip` | |
| Branch CRUD | `branch` / `-m`/`-M` / `-D`; remote delete via `push remote :branch` | Case-only rename retries `-M` |
| Auto-stash on switch | `stash push -m '!!GitHub_Desktop<branch>'` | Marker in message; list via `log -g refs/stash` |

### Multi-step / conflicts

| Scenario | Command pattern | Notes |
| --- | --- | --- |
| Merge / squash-merge | `merge ±--squash ±--no-verify <branch>` | State via `MERGE_HEAD` / `SQUASH_MSG` |
| Merge preview (no WD touch) | `merge-tree --write-tree --name-only --no-messages -z <ours> <theirs>` | NUL count after tree id = conflicts |
| Rebase | `[-c rebase.backend=merge] rebase <base> <target>` | Force **merge** backend (apply unsupported) |
| Interactive rebase (squash/reorder) | `sequence.editor=cat todo >` + `rebase -i` | Fake editor; todo written by app |
| Continue / abort | `rebase --continue\|--skip\|--abort`; `GIT_EDITOR=:` | Progress from stderr + `.git/rebase-merge/*` |
| Cherry-pick | `cherry-pick … --empty=keep -m 1` | State via `CHERRY_PICK_HEAD` |
| Revert | `revert ±-m 1 <sha>` | LFS progress env |

### Product extras

| Scenario | Command pattern | Notes |
| --- | --- | --- |
| Co-authored-by | `interpret-trailers --parse` / `--trailer k=v` | Message on stdin |
| Create PR patch | `format-patch --unified=1 --minimal --stdout <range>` | |
| Worktrees | `worktree list --porcelain -z`; `add` / `remove` / `move` | |
| LFS | `lfs install`; `lfs track --json`; `check-attr filter` | |
| Config / safe.directory | `config -z …`; `config --global --add …` | Dubious ownership |
| Author identity | `var GIT_AUTHOR_IDENT` | Before commit |
| Init | `[-c init.defaultBranch=…] init` | Create repo |

---

## 3. Per-module index (`app/src/lib/git/`)

| File | Role |
| --- | --- |
| `core.ts` | `git()` wrapper, `GitError`, `gitRebaseArguments()` → `rebase.backend=merge` |
| `spawn.ts` | dugite spawn + trampoline; unused by product |
| `authentication.ts` / `environment.ts` | `GIT_TERMINAL_PROMPT=0`, proxy helpers |
| `credential.ts` | `credential fill\|approve\|reject` via dugite **directly** (avoids trampoline recursion) |
| `status.ts` `log.ts` `diff.ts` `diff-index.ts` `diff-check.ts` | Read model |
| `fetch.ts` `push.ts` `pull.ts` `clone.ts` | Remotes |
| `commit.ts` `checkout.ts` `branch.ts` `for-each-ref.ts` | Local history / refs |
| `merge.ts` `merge-tree.ts` `rebase.ts` `cherry-pick.ts` `revert.ts` | Multi-commit flows |
| `stash.ts` `reset.ts` `update-index.ts` `apply.ts` `add.ts` `rm.ts` `checkout-index.ts` | Index / WD |
| `show.ts` `config.ts` `remote.ts` `rev-list.ts` `rev-parse.ts` | Misc plumbing |
| `refs.ts` `update-ref.ts` `var.ts` `reflog.ts` `tag.ts` | Refs / tags / recent |
| `submodule.ts` `lfs.ts` `worktree.ts` `init.ts` | Nested / large files / new repo |
| `format-patch.ts` `interpret-trailers.ts` | PR / trailers |
| `stage.ts` | Orchestrates checkout/add/rm for manual conflict resolve (no direct git) |
| `squash.ts` / `reorder.ts` | Write interactive rebase todo → `rebaseInteractive` |
| `gitignore.ts` / `description.ts` | Mostly filesystem |
| Helpers | `git-delimiter-parser`, `coerce-to-*`, `create-tail-stream`, `push-terminal-chunk`, `multi-operation-terminal-output` |

---

## 4. Cross-cutting patterns (borrow checklist for AngKorGit)

| Pattern | Desktop | Why it matters for libgit2 clients |
| --- | --- | --- |
| Machine-parseable I/O | Porcelain v2, `-z`, custom `%x00` formats | Prefer structured APIs; if ever shelling out, copy NUL conventions |
| Path length | stdin + `-z` for path lists | Windows argv limits |
| Ignore user tooling | `--no-ext-diff`, `TERM=dumb`, fake `GIT_EDITOR` | GUI must stay deterministic |
| Auth inheritance | `GIT_CONFIG_PARAMETERS` credential helper (survives LFS filters); `GIT_ASKPASS=''` | Subprocesses must see same auth |
| Background vs UI | `isBackgroundTask` gates credential prompts | Timed fetch must not pop dialogs |
| Conflicts | Index codes + `diff --check` + `.git/*_HEAD` files | Combine status + filesystem state machine |
| Merge preview | `merge-tree --write-tree -z` without touching WD | High-value “will this conflict?” |
| Rebase backend | Force `rebase.backend=merge` | Apply backend unsupported in their product |
| Commit fidelity | Unstage all → stage UI selection → commit | UI checkbox == commit content |
| Null tree | Hardcoded `4b825dc642cb6eb9a060e54bf8d69288fbee4904` | Unborn HEAD / empty tree |
| Hooks | Optional intercept + user continue/abort | Surface pre-push / pre-commit failures |
| LFS progress | `GIT_LFS_PROGRESS` file | CLI-centric; plan if AngKorGit grows LFS |

---

## 5. Deliberately unusual wraps

- Force `rebase.backend=merge` until Git drops apply backend.
- `credential.ts` bypasses `git()` so trampoline does not recurse.
- Credential helper via `GIT_CONFIG_PARAMETERS`, not only `-c`, so LFS inherits Desktop helper.
- No recursive submodule status (“don’t have a good story”); read `commondir` from disk on Windows to avoid spawn cost.
- Pull does not override user `pull.ff` if set.
- Fast-forward locals via `git fetch .` stdin, not per-branch `merge --ff-only`.
- Tags-to-push via **network** `push --dry-run --porcelain --follow-tags`.
- Partial/line staging via patch + `git apply --cached`, not libgit2 index APIs.
- Clone blocks sensitive home paths + disables clone protection env for their wizard.

---

## 6. What AngKorGit should borrow (2026-09-14)

Context: Unpushed commit markers on the Graph (`history_unpushed`, `packages/core/src/git/unpushed.ts` demo helper) sparked this review. We use **libgit2**, so borrow **product patterns**, not dugite wrappers.

### Worth borrowing (priority)

| Priority | Pattern | Desktop | AngKorGit gap | Product tie |
| --- | --- | --- | --- | --- |
| **High** | Tags still local | `push --dry-run --porcelain --follow-tags` inventory | Push one tag exists; **no** “tags to push” set | Completes Unpushed: commits ↑ but tags stay silent |
| **High** | Fetch then FF tracking locals | `git fetch .` stdin refspecs | Fetch updates remotes only | After Fetch, ahead/behind / Unpushed lag until Pull or checkout |
| **High** | Merge preview without touching WD | `merge-tree --write-tree -z` | Only `merge_can_ff` | “Will this conflict?” before merge/rebase of unpushed work |
| **Med** | Conflict state depth | porcelain v2 + `*_HEAD` + `diff --check` markers | State names + conflicted files; weak leftover-marker / ours-theirs / squash | Multi-step merge/rebase UX next to Graph |
| **Med** | Pull when `pull.ff` unset | Inject `--ff` only if unset | Handles `only`; no default-ff-when-unset | Diverges from Desktop / common CLI expectation |
| ~~**Med**~~ | ~~Auto-stash on dirty switch~~ | Message marker `!!GitHub_Desktop<branch>` | **Done:** ask Stash / Bring; safe checkout first, restore temporary stashes by OID, and apply the same policy to PR checkout (#95) | Kept AngKorGit’s normal multi-stash history instead of Desktop’s overwrite rule |

### Already good enough — do not copy dugite

- **Unpushed OID set** — engine `history_unpushed` (`upstream..HEAD`, cap 500) + Graph/Toolbar/StatusBar (“Not published”).
- **Ahead/behind** — `graph_ahead_behind` on status and branches.
- **Line/hunk stage & discard** — libgit2 apply in `stage.rs`.
- **Hooks** — pre-commit / commit-msg / pre-push hard-fail (no trampoline theater).
- **Stash CRUD + dirty branch switching** — normal multi-stash history plus Stash / Bring handling for branches and pull requests; detached and unborn HEAD can only Bring (#95).
- **Force-with-lease-ish** — advertised tip vs upstream oid on force push.

### Suggested next slices (issue-sized)

1. ~~**Unpushed tags**~~ — done: `remote_unpushed_tags` + Sidebar ↑ + Push-with-tags count + Manage tags panel ([#3](https://github.com/noyobo/angkorgit/issues/3)).
2. ~~**Post-fetch FF of tracking branches**~~ — done: `fetch` calls `fast_forward_tracking_branches` (skips HEAD / other worktrees).
3. **Mergeability preview** — libgit2 merge analysis / merge trees into a throwaway index; surface conflict file count before `merge`/`rebase`.

When a pattern ships, link the issue/PR here. Hard-to-reverse UX → ADR.

---

*Last updated: 2026-09-14*
