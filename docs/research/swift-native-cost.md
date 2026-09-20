# Native Swift + system git — rewrite cost estimate

[中文](./swift-native-cost-zh.md)

> **Purpose**: Cost and feasibility of rewriting AngKorGit as a pure native macOS app (Swift / SwiftUI) that shells out to the system `git` on PATH (e.g. 2.55), instead of Tauri + React + libgit2. Not an ADR — decision notes for later.
>
> **Captured**: 2026-09-20
>
> **Defaults assumed**: macOS only (drop Win/Linux); PATH git with a minimum-version gate; no bundled git binary.

---

## Verdict

**Feasible, but close to building the same product again.** System git (≥2.36 already required by this repo for `git hook run`; 2.55 is fine) matches the [GitHub Desktop / dugite model](./github-desktop-git.md). What you do **not** skip is the full UI, domain state machine, and ~140 git-scenario parsers — it is not “swap libgit2 for `Process`.”

Rough effort (one engineer fluent in SwiftUI + git-client product work, to near current feature parity for daily use):

| Scope | Person-months | Notes |
| --- | --- | --- |
| MVP (open repo, status, simple log/graph, diff, commit, fetch/push, basic branch) | **3–5** | Demoable, not today’s product |
| Core parity (hunk/line stage, conflict UI, worktree, hooks, signing, rebase/cherry-pick + OpOutcome) | **8–12** | “Can do real work” body |
| Full parity (AI, forge/PR, embedded terminal, updater, Tip Frame–level UX polish) | **14–20+** | Near rewriting this repo |

If the current tree is treated as a finished product, a Swift rewrite is roughly **another 0.7–1.2×** of that engineering, and **Win/Linux go to zero**.

---

## Current assets (almost none ship as-is)

```mermaid
flowchart LR
  subgraph today [Today]
    React["React UI ~38k LOC"]
    IPC["ipc.ts ~134 methods"]
    Rust["Rust core ~13k + libgit2"]
    CoreTS["packages/core algorithms"]
  end
  subgraph swift [Swift rewrite]
    SwiftUI["SwiftUI/AppKit UI"]
    GitExec["git Process wrapper"]
    Parsers["porcelain/NUL parsers"]
  end
  React -->|rewrite| SwiftUI
  Rust -->|rewrite as CLI| GitExec
  IPC -->|new types| Parsers
  CoreTS -->|port algorithms only| SwiftUI
```

| Layer | Scale | To Swift |
| --- | --- | --- |
| React UI [`apps/desktop/src`](../../apps/desktop/src) | ~38k LOC, 18 feature folders | **Full rewrite** (SwiftUI/AppKit) |
| Rust engine [`apps/desktop/src-tauri/src/core`](../../apps/desktop/src-tauri/src/core) | ~19 modules, almost all `git2`; [`proc::git`](../../apps/desktop/src-tauri/src/proc.rs) only for hooks/LFS/credential/stash fallback | **Full rewrite** as CLI wrappers |
| IPC [`ipc.ts`](../../apps/desktop/src/core/ipc.ts) | ~134 async methods / ~100 Tauri commands | Internal Swift API; new contract |
| [`packages/core`](../../packages/core) | Graph layout, forge URLs, conflict/diff pure logic | **Port algorithms** by hand; cannot link TS |
| Tests | `git_engine.rs` ~100+; ~118 unit files | **Rewrite** (Swift Testing / XCTest + real git fixtures) |
| Demo / browser path | [`demo.ts`](../../apps/desktop/src/core/demo.ts) ~2.8k lines | Usually drop for native macOS |

Product surfaces: [`apps/desktop/CONTEXT.md`](../../apps/desktop/CONTEXT.md) — Graph, Working copy, Diff/Blame, Conflict resolver, forge, terminal, AI, worktrees, etc.

---

## Can we use system git 2.55?

**Yes — closer to GitHub Desktop than staying on libgit2.**

- Repo already requires **git ≥ 2.36 on PATH** ([`README.md`](../../README.md): `git hook run`). 2.55 covers hooks, worktree porcelain, merge-tree, rebase backend, etc.
- Blueprint: [github-desktop-git.md](./github-desktop-git.md) (~40+ scenario argv map, NUL/`-z`, credential trampoline, exit-code allowlists).
- **Two strategies**:
  - **PATH system git** (preferred here): small install, matches user CLI; risk = version skew (still gate, e.g. ≥2.40) and odd user builds.
  - **Bundled git** (dugite-style): pinned, testable; larger package + notarization cost.

**Default**: PATH git + startup version gate (same idea as today’s hooks gate). Bundle only if App Store / no-Homebrew users matter.

CLI cost vs libgit2 is not “can we invoke,” it is:

1. **Stable parsing** — `status --porcelain=2 -z`, custom `log` formats, `diff`/`apply` stdin, conflict stages `:2:`/`:3:` + `*_HEAD`.
2. **Process concurrency** — many processes per refresh; large-repo status/log need queue, cancel, cache (in-process libgit2 is cheaper today).
3. **Semantic parity** — [`OpOutcome`](../../apps/desktop/src-tauri/src/core/types.rs) (`ok` / `conflicts` / `up_to_date` / `fast_forward`) and [`operation.rs`](../../apps/desktop/src-tauri/src/core/operation.rs) journals must be rebuilt from exit codes + `.git` state files.
4. **Hard cases** — interactive rebase, line stage via `git apply --cached`, signed commits, LFS smudge, credential helpers (no recursion), watcher + UI refresh throttling.

Desktop already solved these; the research doc lists them — known hard work, not unknown research.

---

## Cost by subsystem (core-parity band)

Person-months; parallel work shortens calendar time:

1. **Git exec core** (`git(args)`, env, credential, progress, error class) — **1.5–2.5** (Desktop pattern + research doc)
2. **Daily read/write** (open, status, diff, stage/discard/hunk/line, commit, hooks, blame) — **2–3**
3. **History / Graph** (CLI revwalk feed + Swift lane paint; port [`packages/core` graph](../../packages/core)) — **1.5–2.5**
4. **Network & branches** (fetch/pull/push, merge/rebase, cherry-pick, OpOutcome, worktree) — **2–3**
5. **Three-way conflict UI** — **1–1.5**
6. **App shell** (SwiftUI layout, menus, settings, keychain accounts, FS watch, PTY terminal) — **2–3**
7. **Forge / AI / polish & regression** — **2–4** (cuttable)

**Reusing React does not help** if the goal is pure native (WKWebView ≠ native).  
**Saves**: demo mode, cross-platform CI matrix, Tauri/Rspack toolchain, Windows path/encoding pain.

---

## Stay on Tauri vs Swift rewrite

| | Keep Tauri + libgit2 | Swift + system git |
| --- | --- | --- |
| Platforms | macOS / Win / Linux | **macOS only** |
| UI feel | Web pixel control; Tip Frame cold start | True native controls, a11y, usually better power |
| Git behavior | libgit2 ≠ user CLI edges | **Matches local git** (main sell) |
| Engineering debt | Settled CI/tests | New stack from zero; algorithms portable |
| Team skills | Existing React/Rust | Needs SwiftUI capacity |

Rewrite if the goal is **macOS-native feel + exact system-git behavior**.  
Do **not** rewrite if the goal is cheap iteration on the settled product / keep Win·Linux. A smaller path: grow `proc::git()` hybrid inside the current engine (~one order of magnitude less).

---

## Decision defaults (this note)

- **Platform**: macOS only.
- **Git**: PATH system git, minimum gate (suggest ≥2.40; 2.55 OK); no bundle.
- **UI**: SwiftUI first; AppKit where graph/diff need it.
- **Out of scope**: React-in-WKWebView pretending to be native; Win/Linux in parallel.

---

## Before committing 8–12 person-months: 2–3 week spike

1. `status -z` refresh latency on a large repo vs current libgit2
2. Correctness of hunk/line stage via `git apply`
3. Graph: CLI `log` feed + Swift paint smoothness for one screen

Fail any → stop. Pass → then talk MVP.

---

## Open decisions (later)

- [ ] Accept macOS-only (drop Win/Linux)?
- [ ] PATH git + version gate vs bundled git?
- [ ] If rewrite-leaning: run the spike before promising full parity.

---

## Out of scope for this note

No code, no issue, no architecture change. Cost/feasibility only.
