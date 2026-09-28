# Rust git libraries — selection notes

[中文](./rust-git-libs-zh.md)

> **Purpose**: Record which Rust git library Bayon uses, what the other one can actually do, and when to reopen the choice. Selection notes, not an ADR.
>
> **Captured**: 2026-09-28
>
> **Sources**: Bayon engine (`apps/desktop/src-tauri`, `git2` 0.20 with `vendored-libgit2` and `vendored-openssl`). gitoxide `crate-status.md` on `main`, read the same day — that file is upstream's own checklist, and a checked box is plumbing, not a finished `git` command. The six-cut migration to the system `git` binary in [git-cli.md](../specs/git-cli.md) is a parked draft, not this selection.

---

## Selection

**Keep `git2` (libgit2) for the daily loop.** Status, graph, diff, blame, stage, commit, checkout, merge, rebase, cherry-pick, stash, fetch, and push stay in-process.

The system `git` on PATH stays the patch for what libgit2 does not do, and the engine already calls it for those gaps: `git hook run`, Git LFS smudge after checkout, `git credential fill` / `approve`, and the dirty-index stash fallback. Hook still requires git ≥ 2.36.

**Do not move the engine onto `gix`.** It is the only pure-Rust git implementation, and it does not cover the write loop Bayon already runs.

**Do not migrate that write loop onto the `git` binary as a project.** Hand one operation to `proc::git()` only when the libgit2 patch for that operation costs more than the call.

## The two implementations

Rust has two libraries that can back a git client. `git2` binds the C library libgit2. `gix` (gitoxide) is a Rust rewrite. Helper crates (`auth-git2`, commit-message parsers, subprocess wrappers) are not a third implementation.

| | `git2` 0.20 (Bayon today) | `gix` (gitoxide) |
| --- | --- | --- |
| What it is | Bindings to libgit2 | Pure Rust |
| Build | Vendored libgit2 and OpenSSL; a C toolchain | An ordinary crate. No C, no OpenSSL |
| License | libgit2: GPL-2.0 with Linking Exception | MIT or Apache-2.0 |
| API | Stable across years. Bayon pins 0.20; the 0.21 line exists upstream | Minor versions break callers |
| Who uses it | Desktop clients and toolchains, including this engine | Parts of Cargo's read path; Jujutsu's local git storage |
| Strength | Checkout, merge, rebase, cherry-pick, stash, and push already run in-process | Object database, pack, revwalk, status, diff, clone, fetch |
| Drift from the user's `git` | Real, and already hit (below) | Wider: the write workflows are still unchecked upstream |

Jujutsu is the existence proof for the gap. Local object access moved to `gix`. Push and fetch went to a subprocess, because `gix` could not push.

## Daily loop

| Operation | `git2` in this engine | `gix` (`crate-status.md`) |
| --- | --- | --- |
| status | Yes. The binding cannot stop a walk early, so the boot stamp does not guess a dirty worktree | Yes. Index vs worktree, untracked files, renames |
| history / graph | Yes | Yes. Revwalk, merge-base, describe |
| diff | Yes, including patch text | Line diff, renames, and textconv. A `git apply`-compatible patch and hunk merging are unchecked |
| blame | Yes. An uncommitted edit needs the author read from the commit; `blame_buffer` can leave a null author | Single-file annotation. No worktree changes, no rename tracking |
| stage / index | Yes, including line and hunk | Reads index V2–V4. Adding and removing entries is unchecked |
| commit | Yes. Signing points config search at an empty directory because libgit2 ignores `GIT_CONFIG_GLOBAL` | Create a commit from a tree. Signed commits and tags are unchecked |
| checkout / switch | Yes. External filters are not run; `checkout.rs` smudges those paths with the system `git` afterwards | Low-level checkout exists, including `text`, `ident`, and filter processes. `switch` / `restore` / `reset` orchestration is unchecked, and clean/smudge is not wired through checkout |
| merge, then continue | Yes. A conflict is an `OpOutcome`, not an error | Blob, tree, and multi-merge-base commit merge. Persisting `MERGE_HEAD` and `--continue` / `--abort` are unchecked |
| rebase | Yes, including an interactive todo | `gix-rebase` is an empty checklist |
| cherry-pick / revert | Yes. The queue lives in `operation.rs` | `gix-cherry-pick` and `gix-sequencer` are empty checklists |
| stash | Yes | `gix-stash` is an empty checklist |
| fetch / clone | Yes, with progress | Yes, including shallow, protocol v2, and progress |
| push | Yes. A rejected ref can still return `Ok`; `Remote::push` does not expand `refs/tags/*` | send-pack is unchecked |
| hooks | Not done. The engine calls `git hook run` | `gix-hook` is an empty checklist. `core.hooksPath` is unchecked |
| LFS | Not done. Smudge runs after checkout | `gix-lfs` is a sketch |
| credentials | SSH agent, discovered keys, account token, then `git credential fill` | `gix-credentials` launches `git credential` |
| worktree | Create and list | Open and create a linked worktree. Move, remove, and repair are unchecked |
| SHA-256 / reftable | Not a Bayon path | Listed under unfinished Git 3.0 compatibility |

## Not a third choice

| Crate | Role |
| --- | --- |
| `auth-git2` | SSH agent, key files, and credential helpers for `git2`. Bayon implements that callback itself |
| Subprocess toolkits | Run the user's `git` and parse output. Same behavior as the terminal, one process per call |
| `git-conventional`, `vergen`, and similar | Commit messages or embed a version. They do not read or write a repository |

## Gaps already patched on `git2`

These are the cost of staying, recorded so the next comparison starts from the engine rather than from libgit2's README:

- Checkout runs built-in `crlf` and `ident` only. A Git LFS repo otherwise gets pointer text in the worktree while `git status` stays clean (`checkout.rs`).
- `Remote::push` can return `Ok` when the server rejects a ref, and it does not expand `refs/tags/*` (`remote.rs`).
- `blame_buffer` copies a commit id and leaves a null author on an uncommitted hunk (`blame.rs`).
- Hunk staging line numbers disagree with the patch; `isolate_hunk_for_apply` compensates (`stage.rs`).
- Signing ignores `GIT_CONFIG_GLOBAL` (`sign.rs`).
- The status binding is a full walk (`repo.rs`).

## When to reopen

Reopen this note when either of these becomes true:

1. `crate-status.md` checks push, checkout/switch orchestration, merge continue/abort (including `MERGE_HEAD`), and rebase. Until those four are checked, `gix` replaces a working write loop with an empty one.
2. The patch for one Bayon operation costs more than sending that operation through `proc::git()`. Move that operation. Leave the rest on `git2`.
