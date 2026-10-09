# Development Guide

[中文](./Development-zh.md)

## Quick Links

- 📋 **[Quality Checklist](./Quality-Checklist.md)** — Systematic quality gates for every PR
- 🧪 **[Testing Guide](./Testing-Guide.md)** — Test pyramid, strategies, and best practices
- 📖 **[Coding Standards](./Coding-Standards.md)** — Code style and patterns
- 🧰 **[Skills](./README.md#skills)** — Agent playbooks (workflow / frontend / engine)

---

## Prerequisites

- Node 20+ and pnpm 10+ (`corepack enable` — the repo pins the exact version via `packageManager`)
- Rust stable via [rustup](https://rustup.rs)
- If `sccache` is on `PATH`, `make start` / `make build-app` / `make release-mac` set `RUSTC_WRAPPER` (they do not touch `~/.cargo/config.toml`). Plain `cargo` in `src-tauri` does not
- Tauri v2 system dependencies — see the [official list](https://v2.tauri.app/start/prerequisites/):
  - **macOS**: Xcode command line tools
  - **Linux**: `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libssl-dev libdbus-1-dev`
  - **Windows**: WebView2 (preinstalled on Win 11), MSVC build tools

## Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm install` | install all workspace deps |
| `make logo` | generate app / Dock icons (PNG + icns + ico) |
| `make start` | full desktop app on `:1421` (Rspack + Rust, hot reload). `make dev` stays on `:1420`. Prunes coverage / old crate names; drops incremental over 1GB |
| `make dev` | frontend only, in the browser, on the built-in **demo dataset** |
| `make docs` | Rspress documentation site (`website/`) |
| `pnpm typecheck` | TypeScript across all packages |
| `pnpm test` / `pnpm test:watch` | unit tests (Vitest) |
| `pnpm test:e2e` | Playwright against demo mode |
| `cd apps/desktop/src-tauri && cargo test` | git engine integration tests (real temp repos) |
| `make build-app` | local `.app` with `--debug`, reuses `make start`'s `target/debug` |
| `make release-mac` | ship: fat LTO + `.app` + DMG (separate `target/release`; slow even if deps did not change) |
| `make install-mac` | copy the release `.app` from `make release-mac` into /Applications and launch |
| `make prune-target` | drop coverage leftovers, old crate names; incremental only if over 1GB |
| `make clean-target` | delete `src-tauri/target` (full Rust rebuild next time) |
| `bun run website:build` / `bun run website:preview` | build / preview the static docs site (`make docs` for dev) |

## Demo mode

`src/core/ipc.ts` detects whether it runs inside Tauri. Outside (plain browser), every command is answered by `src/core/demo.ts` — a deterministic 400-commit synthetic repository with branches, merges, a dirty working copy seeded in **merge** state (two conflicted files + Continue/Abort; Abort or resolve-all clears it), mutating stage/discard, image/binary Diff paths, multi-stash, and two remotes (`origin` over HTTPS, `upstream` over SSH) so Edit remotes and Push to / Pull from are visible. Use it for all UI work; it is also what CI's Playwright job tests. See the Demo fixtures table in `.cursor/skills/angkorgit-workflow/SKILL.md`.

To exercise continuous Multi-diff, open Bayon in the browser demo, choose History, and select the `feature/lanes` tip. Its first file is taller than the viewport. Scroll over its code into the next file, then check split view, wrapping, whole-file mode, folding the sticky title, and `[` / `]` at the first and last files. The stack owns vertical scrolling; `DiffViewer.viewportRef` supplies that viewport while `scrollRef` scopes each file’s selection. Section layout changes refresh every file’s visible slice.

## Working on the Rust engine

The engine lives in `apps/desktop/src-tauri/src/core/`, one module per domain area. Conventions:

- Commands (`commands.rs`) stay thin — parse args, call `core::*`, return serde types.
- Everything blocking goes through the `blocking()` helper (`spawn_blocking`).
- Every operation that can leave the repo mid-state (merge, rebase, cherry-pick) returns an `OpOutcome` with `status: "conflicts"` rather than an error.
- Add integration coverage in `tests/git_engine.rs` for every new engine function — tests create real repositories in a temp dir.

## Adding an AI provider

1. Implement the adapter in `packages/core/src/ai/providers.ts` (one function, ~40 lines).
2. Register it in `createAiProvider` and `AI_PROVIDER_PRESETS`.
3. Done — settings UI, capabilities and transport pick it up automatically.

Installed AI-CLI agents (Claude Code, Codex, Gemini CLI, OpenCode) follow a different
path: add the agent's argv/stdin shape in `packages/core/src/ai/cliAgents.ts` and its
binary to the allowlist in `apps/desktop/src-tauri/src/ai_cli.rs`.

## Release

Tag `v*` and push: `.github/workflows/release.yml` builds macOS (universal), Windows and Linux bundles via `tauri-action` and attaches them to a draft GitHub release.
