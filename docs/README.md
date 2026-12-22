# Bayon Documentation Hub

[中文](./README-zh.md)

[Internal guides](./guides/en/guide/start/introduction.md) · [Internal product notes (Chinese)](./product/index.md) · [Public website](../website/README.md)

> **For AI assistants**: Codex and Cursor start with [AGENTS.md](../AGENTS.md), including shared theme guidance. Then read [Skills](#skills) and the relevant docs in this folder. Do not look for `CLAUDE.md`. Human readers who prefer Chinese: use `*-zh.md` (index: [README-zh.md](./README-zh.md)). This-repo issues and PRs are English; source is English; docs stay bilingual.

## 📚 Document Categories

### 🚀 Getting Started

1. **[../README.md](../README.md)** — Install, commands, repo layout
2. **[Development](./Development.md)** — Daily workflow, demo mode, Rust engine, AI providers
3. **[Upstream](./Upstream.md)** — `noyobo/angkorgit` stays the GitHub fork; checkout path is `UPSTREAM_CHECKOUT` in `.env.local`

### ✅ Quality Assurance

1. **[Quality Checklist](./Quality-Checklist.md)** ⭐ — Design → test → pre-PR → CI
2. **[Testing Guide](./Testing-Guide.md)** ⭐ — Test pyramid, unit vs E2E
3. **[E2E Testing](./E2E-TESTING.md)** — E2E must hit a production build, not `dev`

### 📖 Standards

- [Diff code organization](./notes/diff-organization.md) — model, document state, layout, render and interaction ownership.

1. **[Coding Standards](./Coding-Standards.md)** — Fragment, a11y, commit messages
2. **[Focus and selection](./notes/focus-interaction.md)** — keyboard frame, list wash, titles, text selection
3. **[List style](./notes/list-style.md)** — shared inset and rounded row wash for Changes, commit files, and the graph
4. **[Column arrows](./notes/column-arrows.md)** — left and right move between named columns; up and down stay in the list
5. **[ADRs](./adr/)** — Hard-to-reverse calls. [Semantic workspace focus](./adr/0015-semantic-workspace-focus.md), [Theme registry owns the palette contract](./adr/0014-theme-registry-owns-palette-contract.md), [Code color follows the theme](./adr/0028-code-color-follows-the-theme.md), [Standard and Preview layouts](./adr/0012-standard-and-preview-layouts.md), [Preview layout mode](./adr/0024-preview-layout-mode.md), [Changes / History is the only layout](./adr/0026-changes-history-is-the-only-layout.md), [Staged is a check, not a group](./adr/0027-staged-is-a-check-not-a-group.md), [The Inspector subject is explicit](./adr/0025-inspector-subject-is-explicit.md), [Blame is a file view](./adr/0003-blame-is-a-file-view.md), [File type icons are Material](./adr/0004-file-type-icons-are-material.md), [Editor icons are Simple Icons](./adr/0005-editor-icons-are-simple-icons.md), [Terminal session lives in sessions.ts](./adr/0006-terminal-session-lives-in-sessions.md), [File view follows the list cursor](./adr/0008-file-view-follows-the-list-cursor.md), [Large diffs paint windowed](./adr/0009-large-diffs-wait-for-show-diff.md), [Identifiers JetBrains / prose Inter+ss02](./adr/0010-identifiers-jetbrains-prose-inter-ss02.md)

### 🔬 Research

1. **[GitHub Desktop git commands](./research/github-desktop-git.md)** — dugite argv / scenario map for borrowing into Bayon
2. **[WebStorm Diff interaction map](./research/webstorm-diff.md)** — Diff Viewer vs Bayon phases (nav / overview / code lens)
3. **[Native Swift + system git cost](./research/swift-native-cost.md)** — macOS-only rewrite feasibility / person-month estimate (not an ADR)
4. **[Rust git libraries](./research/rust-git-libs.md)** — `git2` vs `gix` selection notes for the engine (not an ADR)
5. **[Syntax highlight](./research/syntax-highlight.md)** — syntect on desktop, highlight.js in the demo; giallo and the tree-sitter wrappers stay out (not an ADR)

### ⚛️ React 19.x

1. **[react/](./react/README.md)** — Local mirrors of React 19 / 19.2 / 19.3 release posts + Bayon usage (View Transitions, Activity). Agents: read here before inventing 19.x patterns; linked from [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md).

---

## Skills

Agent playbooks live in [`.cursor/skills/`](../.cursor/skills/). Codex discovers them through relative symlinks in [`.agents/skills/`](../.agents/skills/). Both editors use the root [AGENTS.md](../AGENTS.md) for shared instructions, theme-token constraints, and routing. The `bayon-feat`, `bayon-fix`, and `bayon-hotfix` skills support explicit invocation. The routing in `AGENTS.md` also tells agents when to read those playbooks directly. The user-run verification rule overrides generic test checklists, and Codex omits the legacy Cursor authorship footer.

| Skill | When | Path |
| --- | --- | --- |
| **bayon-hotfix** | Unpushed leftover — not a bug, no issue, rewrite the commit | [SKILL.md](../.cursor/skills/bayon-hotfix/SKILL.md) |
| **bayon-feat** | New capability — issue first | [SKILL.md](../.cursor/skills/bayon-feat/SKILL.md) |
| **bayon-fix** | Defect that originated in upstream — issue first | [SKILL.md](../.cursor/skills/bayon-fix/SKILL.md) |
| **angkorgit-workflow** | Feature, bug, PR, quality gates, toolchain | [SKILL.md](../.cursor/skills/angkorgit-workflow/SKILL.md) |
| **angkorgit-frontend** | React 19.x, `ipc.ts` / `demo.ts`, tokens, a11y | [SKILL.md](../.cursor/skills/angkorgit-frontend/SKILL.md) · [docs/react](./react/README.md) |
| **angkorgit-engine** | `src-tauri`, libgit2, `commands.rs`, `git_engine.rs` | [SKILL.md](../.cursor/skills/angkorgit-engine/SKILL.md) |
| **angkorgit-issue** | Draft or file an upstream discussion when requested | [SKILL.md](../.cursor/skills/angkorgit-issue/SKILL.md) |

New git operation: follow **frontend** + **engine** (Rust `core/` → thin command → `generate_handler` → `ipc.ts` + `demo.ts` → `git_engine.rs` test).

---

## 🎯 Quick Navigation by Task

### Add a feature

1. **`/bayon-feat`** — issue first on this repo — search (no duplicates); skip side-fixes already covered by an open ticket. Label **`upstream`** vs **`fork`**. See [angkorgit-workflow](../.cursor/skills/angkorgit-workflow/SKILL.md)
2. [Quality Checklist](./Quality-Checklist.md). UI? [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md). Git op? also [angkorgit-engine](../.cursor/skills/angkorgit-engine/SKILL.md)
3. Unit test first ([Testing Guide](./Testing-Guide.md)); E2E only for a critical user journey
4. Commits end with `(#N)`. User-facing? `CHANGELOG.md`

### Hotfix (unpushed, we introduced it)

1. **Not a bug.** Branch has not been pushed. **No new issue.** Optional `/bayon-hotfix`.
2. Patch the shared place. Fold into the unpushed commit (rewrite it). User-facing? `CHANGELOG.md` with no `(#N)` unless an open ticket already covers it.

### Fix a bug

1. Only if the defect **originated in upstream**. `/bayon-fix` — issue first. Duplicate → comment. Label `upstream` (+ `angkorgit-issue` when filing)
2. [Quality Checklist](./Quality-Checklist.md) § 6 — screenshot, then root cause (usually missing `role`, not timeout)
3. Failing unit test first. Commits end with `(#N)`
4. Recurring pattern → add a line to Quality Checklist

### Review / PR

1. [Quality Checklist](./Quality-Checklist.md) PR section
2. [Coding Standards](./Coding-Standards.md)
3. Local CI: `bun run format:check && bun run typecheck && bun test`

### Understand the codebase

1. [Development](./Development.md) + [../README.md](../README.md)
2. Skills above for the layer you are in
3. Grep — layout is `apps/desktop/src/` (React), `apps/desktop/src-tauri/` (engine), `packages/core/` (pure TS)

---

## 📋 Document Metadata

| Document | Type | Audience | AI Priority |
|----------|------|----------|-------------|
| [.cursor/skills/](../.cursor/skills/) | Playbook | AI | ⭐⭐⭐ Primary |
| [Quality-Checklist.md](./Quality-Checklist.md) | Process | Developers | ⭐⭐ High |
| [Testing-Guide.md](./Testing-Guide.md) | Reference | Developers | ⭐⭐ High |
| [E2E-TESTING.md](./E2E-TESTING.md) | Guide | Developers | ⭐⭐ High |
| [Development.md](./Development.md) | Guide | Developers | ⭐ Medium |
| [Upstream.md](./Upstream.md) | Guide | Developers / AI | ⭐⭐ High (when reading or PRing cheat2001/angkorgit) |
| [Coding-Standards.md](./Coding-Standards.md) | Reference | Developers | ⭐ Medium |
| [adr/](./adr/) | Decisions | Developers | ⭐ Medium |
| [research/github-desktop-git.md](./research/github-desktop-git.md) | Research | Developers / AI | Medium |
| [research/webstorm-diff.md](./research/webstorm-diff.md) | Research | Developers / AI | Medium |
| [research/swift-native-cost.md](./research/swift-native-cost.md) | Research | Developers / AI | Medium |
| [research/rust-git-libs.md](./research/rust-git-libs.md) | Research | Developers / AI | Medium (when choosing a git backend) |
| [notes/file-dock-interaction.md](./notes/file-dock-interaction.md) | Reference | Developers / AI | Medium |
| [notes/branch-menu-keyboard.md](./notes/branch-menu-keyboard.md) | Note | Developers / AI | Medium |
| [notes/focus-interaction.md](./notes/focus-interaction.md) | Reference | Developers / AI | ⭐⭐ High (when touching focus or selection) |
| [notes/list-style.md](./notes/list-style.md) | Reference | Developers / AI | ⭐⭐ High (when touching a file or commit list) |
| [notes/column-arrows.md](./notes/column-arrows.md) | Reference | Developers / AI | ⭐⭐ High (when touching list arrow keys) |
| [react/](./react/README.md) | Reference | AI / Developers | ⭐⭐ High (when touching 19.x APIs) |
| [../README.md](../README.md) | Overview | All | ⭐ Medium |
| [../TESTING_STRATEGY.md](../TESTING_STRATEGY.md) | Overview | Developers | Medium |
| [README-zh.md](./README-zh.md) | 中文索引 | 人 | — |

---

## 🤖 AI Assistant Guidelines

**Code change**: judge first — do not always file an issue. New capability → `/bayon-feat` (issue). Upstream-originated defect → `/bayon-fix` (issue). Unpushed leftover → `/bayon-hotfix` (rewrite the commit, no issue). Then Quality Checklist → tests → Coding Standards.

**Bug**: only when it originated in upstream. Otherwise it is not a bug. Do not bump E2E timeouts.

**Git engine**: [angkorgit-engine](../.cursor/skills/angkorgit-engine/SKILL.md). **UI / IPC**: [angkorgit-frontend](../.cursor/skills/angkorgit-frontend/SKILL.md). **Commands**: Development.md (package manager is **bun**, not pnpm).

```
.cursor/skills/          (agent playbooks)
    ↓
docs/Quality-Checklist.md
    └─→ Testing-Guide.md + E2E-TESTING.md
docs/Development.md
docs/Coding-Standards.md
```

**By path**:
- `apps/desktop/src/` → angkorgit-frontend
- `apps/desktop/src-tauri/` → angkorgit-engine
- `packages/core/` → unit-test in `tests/unit/`; types stay in sync with Rust serde camelCase
- `tests/` → Testing-Guide.md

---

## 📝 Contributing to Docs

1. Add a purpose line at the top of a new doc.
2. Link it from this README (category + metadata table).
3. Add a `*-zh.md` sibling for humans (Chinese). Keep both in sync. Link `[中文]` / `[English]` at the top.
4. Cross-link related docs. Do not invent files that are not in the repo.

---

## 🔄 Maintenance

- After a production issue: Quality-Checklist.md
- After a workflow change: the matching `.cursor/skills/*/SKILL.md`
- Before a PR: `bun run format:check` (husky format-only does not match CI import order)

---

*Last Updated: 2026-09-20*
