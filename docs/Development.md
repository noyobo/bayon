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

| Command                                             | What it does                                                                                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                                      | install all workspace deps                                                                                                                          |
| `make logo`                                         | generate app / Dock icons (PNG + icns + ico)                                                                                                        |
| `make start`                                        | full desktop app on `:1421` (Rspack + Rust, hot reload). `make dev` stays on `:1420`. Prunes coverage / old crate names; drops incremental over 1GB |
| `make dev`                                          | frontend only, in the browser, on the built-in **demo dataset**                                                                                     |
| `make docs`                                         | Rspress documentation site (`website/`)                                                                                                             |
| `pnpm typecheck`                                    | TypeScript across all packages                                                                                                                      |
| `pnpm test` / `pnpm test:watch`                     | unit tests (Vitest)                                                                                                                                 |
| `pnpm test:e2e`                                     | Playwright against demo mode                                                                                                                        |
| `cd apps/desktop/src-tauri && cargo test`           | git engine integration tests (real temp repos)                                                                                                      |
| `make build-app`                                    | local `.app` with `--debug`, reuses `make start`'s `target/debug`                                                                                   |
| `make release-mac`                                  | ship: fat LTO + `.app` (separate `target/release`; slow even if deps did not change)                                                          |
| `make install-mac`                                  | copy the release `.app` from `make release-mac` into /Applications and launch                                                                       |
| `make prune-target`                                 | drop coverage leftovers, old crate names; incremental only if over 1GB                                                                              |
| `make clean-target`                                 | delete `src-tauri/target` (full Rust rebuild next time)                                                                                             |
| `bun run website:build` / `bun run website:preview` | build / preview the static docs site (`make docs` for dev)                                                                                          |

## Demo mode

For SQL context folding, run `bun run dev` and open Changes → `src/data/palette-seed.sql` with Hide unchanged regions on. The hunk starts at line 478 with three context lines on each side. Expand the 477-line head or disable Hide unchanged regions to restore all 521 new-side SQL lines; the 35-line tail also expands. Compare inline/split and wrapping: the same three additions and two deletions stay selectable.

`src/core/ipc.ts` detects whether it runs inside Tauri. Outside (plain browser), every command is answered by `src/core/demo.ts` — a deterministic 400-commit synthetic repository with branches, merges, a dirty working copy seeded in **merge** state (two conflicted files + Continue/Abort; Abort or resolve-all clears it), mutating stage/discard, image/binary Diff paths, multi-stash, and two remotes (`origin` over HTTPS, `upstream` over SSH) so Edit remotes and Push to / Pull from are visible. Use it for all UI work; it is also what CI's Playwright job tests. See the Demo fixtures table in `.cursor/skills/angkorgit-workflow/SKILL.md`.

To exercise continuous Multi-diff, open Bayon in the browser demo, choose History, and select the `feature/lanes` tip. Disable Hide unchanged regions so its first file is taller than the viewport. Scroll over its code into the next file, then check split view, wrapping, whole-file mode, folding the sticky title, and `[` / `]` at the first and last files. The stack owns vertical scrolling; `DiffViewer.viewportRef` supplies that viewport while `scrollRef` scopes each file’s selection. Section layout changes refresh every file’s visible slice.

## Commit choices and Git's index

Single-file and all-files commit review share `core/commitReviewResources`: pending reads are deduplicated, immutable Diff documents use an estimated 32 MiB cache budget, and full-SHA file text uses 16 MiB. Mutable working-copy text bypasses that cache. `useCommitReview` publishes the manifest before individual documents and rejects superseded publications. `useMultiDiffWindow` observes all lightweight file shells with one IntersectionObserver and schedules nearby reads after a paint opportunity, with two readers per batch. Only nearby expanded files mount `MultiDiffFileBody`; measured placeholders preserve stack geometry and adjustment above the viewport preserves the scroll anchor. Expanded sessions follow the cached source document. Unknown change totals show a floor with `+`; N/P resolves an unseen file's change offsets before crossing into it. Full-file text, wrapping and expansion still belong to the visible document hook. `multi.window` records the active window; `multi.documents` distinguishes loaded documents from mounted painters. In `commit-lab`, select `perf: review many files`, choose All files and check scroll/revisit, collapse, file search, bracket steps, N/P, whitespace filtering, inline/split, wrap and whole-file mode.

Commit browsing has three priorities: update the Graph cursor, show commit files, then open Diff. `subjectFollow` defers Inspector and all-files synchronization with `scheduleAfterPaint`; `useFileViewFollow` gives the file cursor/list the same paint opportunity before opening the dock. Click/Enter and boundary rows skip the 80 ms keyboard idle delay, but still yield a frame and following task. New selections cancel queued work, and commit-file opens check the Graph selection epoch. Native `commitFiles` shares pending reads and caches 32 immutable commit lists by repository and OID; failures remain retryable. Commit Diff publication uses a React transition. Code, hunk headers and expansion controls all obey the virtual viewport with overscan. Check inline/split, wrapping, context expansion, keyboard boundary rows and all-files scope with the adjacent lockfile commits in `commit-lab`; earlier clicks must not reopen stale Diff targets. Logs add `commit.inspector-follow` and `commit.files-frame` so selection → files → Diff can be compared with the existing load/paint measurements.

Packaged Diff diagnostics use the daily log under `~/Library/Application Support/dev.bayon/logs/` on macOS. With audit logging enabled, `commit.select`, `diff.load-start`/`diff.load-end`, IPC command entries and `diff.paint` share the commit OID and file. Rust `diff.commit-files`, `diff.commit-file`, `diff.file-text` and `diff.highlight` separate `queue_ms` from `engine_ms`; IPC duration also includes transport and waiting for the webview thread. `diff.rows` measures row preparation; `diff.paint` measures moved-block matching and highlight preparation, plus the time from render entry to the next animation frame (not proof of completed screen paint). `diff.frame-gap` samples gaps of at least 100 ms while visible during the first three seconds after a file target changes. Native and UI highlighting share `jobId` and `generation`. Compare those stages after selecting `bun.lock` and alternating large/small revisions. The browser demo's `commit-lab` has adjacent `perf: large lockfile update` and `perf: small lockfile update` commits for the same path.

Diff is organized by responsibility: see [Diff code organization](./notes/diff-organization.md). Show whitespace only paints symbols; Ignore whitespace ignores all whitespace, with a boolean preference for working and review views. Legacy trim preferences migrate to enabled Ignore whitespace. Desktop all-whitespace comparison uses libgit2; demo normalization ignores both inner and edge spacing. Whitespace filtering hides change bars and line/hunk checks and clears partial choices; whole-file choices remain. In `bun run dev`, use `whitespace-fixture.ts` to check the hidden controls and retained token edits, and use History → `feature/lanes` → `reviewRows.ts` to check folding and full-file recovery. Files without recoverable text retain supplied context.


Word-diff paint uses the shared `pairSides`/`wordDiff` domain functions in Diff and Conflict. Identical lines anchor ordered pairing; a bounded weighted alignment chooses similar replacements globally. Unicode code points and camelCase/acronym subwords form tokens. Common token prefixes/suffixes are removed before bounded LCS, short punctuation gaps between edits merge for readability, and similarity counts letters/numbers rather than indentation. Low-confidence or over-budget comparisons omit inner paint without changing the line diff. Full-line ranges are computed before clipping, including template expressions. In `bun run dev`, open `CommitGraph.tsx` around line 11000 and toggle Word diff, inline/split and wrap: inserted log lines stay unpaired, the two identifier edits remain separate, Chinese changes refine and the visible identifier on the long line is highlighted. Conflict view uses the same pairing; test an unrelated insertion beside a modified line.

Line-number gutters reserve one shared digit count from both sides of the diff, original hunk coordinates and loaded full-file lengths. CSS sizes each gutter in the actual monospace font using `ch`, plus a separate check slot, padding and border allowance. Inline width derives from two gutter widths. A reading session keeps its largest reservation across filtering, expansion and view changes. In the demo, open `CommitGraph.tsx` and use the final hunk around lines 9999/10000; checks and numbers must stay separate in inline/split and wrapped views.

Diff check ink is refreshed with the theme and accent. `diffSelectionInk` composites the accent over the raised surface, preserving accent hue and saturation while adjusting lightness for readable checks. All checks share the resulting ink. The change-bar column mixes 4% foreground into the gutter surface for a subtle neutral separation; check contrast uses this same base. Bars distinguish unselected, partial and selected choices with 8%, 12% and 16% washes; hover uses 14% or 20% for selected bars. The contrast calculation covers these washes and the 10%/15% line gutter plates. In the existing demo, compare all three selection states in `CommitGraph.tsx` with light/dark themes and bright yellow versus blue custom accents.

Working-copy checks are session choices for the next commit, held per repository in `features/commit/selectionStore.ts`. New files default to included. File, hunk and line checks do not stage or unstage Git content. The working diff compares HEAD with the complete worktree. Changing working-copy Ignore whitespace clears the current repository’s partial choices, preserves all/none choices and explains the reset; filtered selection controls offer to show whitespace. Review/history filtering has its own preference and does not reset commit choices. Whole-file expansion retains original hunk coordinates. File edits invalidate partial choices instead of applying old coordinates to a new patch.

Both commit entry points and AI previews use the same `CommitSelectionFile` payload. `core/commit_selection.rs` builds a selected index from HEAD. Preview never writes the index. Commit/amend writes that index and runs the existing hooks/signing path; failure restores the original index. On success, excluded changes remain in the worktree and are unstaged, including content previously staged outside Bayon. This follows Desktop's index rebuild model. Binary, image, renamed and submodule changes use whole-file choices. A merge requires every staged resolution to be included.

Manual checks: in `bun run dev`, abort the seeded merge, open Changes → `src/features/graph/CommitGraph.tsx`, exclude all files and choose one hunk or line. Toggle whitespace filtering to see partial choices clear, then choose again and commit; only unselected changes should remain. Repeat in `bun tauri:dev` with two modified files, one already staged from the terminal. Before commit, selection must leave `git diff --cached` unchanged; after commit, only selected changes belong to HEAD. A failing pre-commit hook must leave HEAD, the original index and the worktree unchanged.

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

In GitHub Actions, choose **macOS Release → Run workflow** and select the branch to build. The manual workflow verifies both Apple Silicon and Intel slices and publishes the selected commit. Download the PKG and its SHA-256 checksum from **Releases → Assets**. The release notes show the signing and notarization status.

The PKG installs `/Applications/Bayon.app` and selects the CLI by default. Customize can deselect it. The installer leaves existing commands alone and otherwise links `/usr/local/bin/bayon` to the bundled launcher so in-app updates also update the CLI. Existing installations can keep updating without a PKG. Run the installer once to add the link or use Settings → Integrations. Verify with `bayon --help` and compare the PKG with `SHA256SUMS`.

The first macOS launch checks the login shell's Git version, global commit identity and CLI resolution after first paint. Missing Git does not block startup. Repository hooks require Git 2.36+. Settings → Git → Check again also reports optional SSH and Git LFS paths. Use `?demoGit=missing`, `?demoGit=old` or `?demoGit=ready` to preview the results.

For the Installer identity, add the Base64-encoded encrypted P12, password and SHA-1 fingerprint as `APPLE_INSTALLER_CERTIFICATE`, `APPLE_INSTALLER_CERTIFICATE_PASSWORD` and `APPLE_INSTALLER_IDENTITY` to the same main-only environment. Local `make pack-mac` uses `MAC_INSTALLER_IDENTITY` when available. Use `make dist-mac` to notarize with both Developer ID identities.

- `developer-id` (`main` only) signs the app and PKG without Apple notarization.
- `notarized` (default, `main` only) also submits the PKG to Apple and staples and validates the ticket before publication.
- `ad-hoc` builds an unsigned installer with an ad-hoc signed app on any branch without using the signing environment.

Restrict the `macos-signing` GitHub environment to the `main` branch. Store the Base64-encoded encrypted P12 in `APPLE_CERTIFICATE`, its password in `APPLE_CERTIFICATE_PASSWORD`, the certificate SHA-1 fingerprint in `APPLE_SIGNING_IDENTITY` and the team ID in `APPLE_TEAM_ID`. For notarization, add `APPLE_ID` and an app-specific password in `APPLE_PASSWORD` to the same environment. A signing or notarization failure blocks publication.

The release title, asset label and status bar share the build label, for example `26.1221.1010(1234ddff)`. The download uses `Bayon-26.1221.1010-1234ddff.pkg` so the filename matches the checksum file. The timestamp uses Beijing time and the suffix is the first eight characters of the commit SHA. Tauri compares numeric components without leading zeros, so `27.0105.0908(1234ddff)` becomes `27.105.908` internally. Publish at most one stable build per Beijing minute. The workflow rejects older or equal versions.

Only `notarized` promotes a release to **Latest**. Store the encrypted Tauri updater key and its password in `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` in the same restricted environment. The key must match the public key in `tauri.conf.json`. The workflow signs the stapled universal `Bayon.app.tar.gz` with its version and publishes the archive, its `.sig` and `latest.json`. Both Mac architectures use the same public download without a GitHub token. Other signing modes publish pre-releases only.

Install the first build with the new public key from the PKG into Applications. Bayon checks at startup, every four hours and when you click the version. It downloads and verifies the update in memory. Choose **Restart to update** in the status bar or on the welcome page to install and restart. Closing Bayon discards the pending download. Preview the ready state with `?demoUpdate=1` after five seconds. Clicking it in the demo does not install or restart. To preview the status bar locally, run `BAYON_BUILD_VERSION='26.1221.1010(1234ddff)' bun run dev`.

One diff layout button cycles Auto → Inline → Split; its icon and tooltip identify the current mode and next action. Auto uses side-by-side at pane widths of at least 900 CSS pixels, otherwise inline; an added or deleted file stays inline because only one side has content; explicit choices persist. Review with the demo pairing fixture while resizing the diff pane, including wrap and search. Check the untracked and unstaged-delete working-copy rows against a modified one at the same width. Image comparison modes remain independent.
