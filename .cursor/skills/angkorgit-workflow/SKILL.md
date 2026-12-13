---

name: angkorgit-workflow
description: Bayon release workflow for features, fixes, PRs, tests, issue triage, demo fixtures, changelog, and commits. Also covers editing the separate upstream checkout.
---

# Bayon workflow

Index: [docs/README.md](../../../docs/README.md). Hub lists only files that exist.

## Language (this repo)

| Surface                                   | Language                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Issues, PRs, comments on **noyobo/bayon** | English only (titles and bodies)                                                                                                     |
| Source (`apps/`, `packages/`, `tests/`)   | English only — no Chinese in code, comments, or user-facing UI strings unless the string is a demo fixture                           |
| Repo docs                                 | Bilingual: English `docs/*.md` + human `docs/*-zh.md`                                                                                |
| Commits                                   | English subject: `<type>: <description> (#N)` when there is a ticket. Unpushed corrections omit `(#N)` and rewrite the local commit. |

Upstream **cheat2001/angkorgit** is English only. Filing a discussion is `angkorgit-issue`. Editing that checkout is **Upstream checkout** below.

## Upstream checkout

Path, the trailer ban, and `gh pr create --repo cheat2001/angkorgit` are [docs/Upstream.md](../../../docs/Upstream.md). Do not restate them, and do not recite this section back when you follow it.

That tree is a different product. Do not apply this skill's bun commands, Biome, [AGENTS.md](../../../AGENTS.md) theme rules, or "English comments are fine". Their spec is `CLAUDE.md` in the checkout. Read the sections you are about to touch (§6, §6.5, the matching §8 gotcha, §9) before editing.
- **No comments in source.** Not `//`, not `/**`, not explainers. Machine directives only (`eslint-disable`, `@ts-expect-error`, `/// <reference>`, Rust `#[allow]`). Name the intent. A fixture string such as `'// cache'` is data.
- **Context goes in their docs, in the same change.** A new file gets a line in the `CLAUDE.md` layout tree, a sentence in the section that owns the behavior, and a phrase in the §9 testing map. A user-facing change also gets `CHANGELOG.md` `[Unreleased]`.
- **Their toolchain.** `pnpm`, vitest (`pnpm exec vitest run`), `tsc --noEmit`. Not bun, not Biome.
- **Pure logic** lives in `packages/core`. If the UI already imports the helper from a feature file, re-export it there. Every caller of the old behavior, including the minimap, uses the new function.
- **Demo counts** (`additions` / `deletions`) are the real line totals after the fixture. The field is often already stale; do not add your delta to it.
- **A discussion issue stays open.** PR body says `Follows #N`. Do not write `Fixes` or `Closes`. Fill `.github/PULL_REQUEST_TEMPLATE.md`.
- **Do not port a Bayon-only behavior** their `CLAUDE.md` already specifies the other way. `wordDiff` past `WORD_DIFF_MAX_CELLS` stays whole-line equal (G11) unless that gotcha is what you are changing.

## Docs

| File                                  | Use for                                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `docs/Development.md`                 | Commands (ignore its pnpm mention — this repo is bun)                                              |
| `docs/Upstream.md`                    | `noyobo/angkorgit` (still the upstream fork); checkout path is `UPSTREAM_CHECKOUT` in `.env.local` |
| `docs/Quality-Checklist.md`           | a11y, pre-PR, CI lessons                                                                           |
| `docs/Testing-Guide.md`               | Pyramid: unit vs E2E                                                                               |
| `docs/E2E-TESTING.md`                 | E2E against production build, not `dev`                                                            |
| `docs/Coding-Standards.md`            | Fragment, commits, a11y; named Delete/create + semantic icons                                      |
| `docs/research/github-desktop-git.md` | External: Desktop dugite argv / scenarios (borrow checklist)                                       |
| `CHANGELOG.md`                        | User-facing changes                                                                                |

## Toolchain (trust `package.json`)

- Package manager: **bun** (`packageManager: bun@1.4.2`)
- Unit tests: **`bun:test`** (`import { describe, expect, it } from 'bun:test'`) — not Vitest
- E2E: **rstest + Playwright** (`bun run test:e2e`)
- Format: Biome (`bun run format:check` = `biome ci .`)
- Git engine: Rust + libgit2

```bash
bun run dev                 # browser demo mode (UI work)
bun tauri:dev               # full desktop app
bun test                    # unit tests
bun run test:e2e            # Playwright smoke (needs prod build served)
bun run typecheck
bun run format:check
cd apps/desktop/src-tauri && cargo test
```

Pre-PR (Rust touched → also cargo):

```bash
bun run format:check && bun run typecheck && bun test && bun run test:e2e
cd apps/desktop/src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
```

Husky only runs `lint-staged` → `biome format --write`. That does **not** organize imports. CI runs `biome ci .`. Always `format:check` before push.

## Layout

```
apps/desktop/src/            React (features/, components/, core/ipc.ts + demo.ts)
apps/desktop/src-tauri/      Tauri + git engine (commands.rs thin, core/ per domain)
packages/core/               Pure TS domain (types, graph, forge, AI)
packages/design-system/      tokens.css + primitives (PaneHeader, SearchInput, …) — no hex in components
tests/unit/*.test.ts         bun:test
tests/e2e/smoke.test.ts      critical user flows only
```

Aliases: `@/` → `apps/desktop/src`, `@bayon/core`, `@bayon/design-system`.

UI chrome details / a11y / IPC dual-path / **Tip Frame boot path**: **`angkorgit-frontend`**. Engine: **`angkorgit-engine`**. New panes and design-system exports must stay off the cold-start import graph — [`.cursor/rules/boot-path-components.mdc`](../../rules/boot-path-components.mdc).

### Column chrome vocabulary (say these names)

When describing or editing workspace columns, use the shared primitives — do not hand-roll another padded header div:

| Name                   | What it is                                                           | Token lock                                                                                                                                              |
| ---------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`PaneHeader`**       | Content-sized top strip of a column (Graph, Inspector, Diff…)        | **`p-1.5`** + `bg-transparent` + `border-b border-border-subtle` (`paneHeaderClass`). Children determine height; do **not** override height or padding. |
| **`IslandPanel`**      | Tool-window plate on the canvas                                      | `islandPanelClass` → `rounded-island bg-island shadow-island`                                                                                           |
| **Toolbar**            | Content-sized repository action island                               | `mx-island p-2`; controls determine height                                                                                                              |
| **Graph rows**         | Virtualized rows with SVG lane geometry                              | fixed `ROW_HEIGHT` + `GRAPH_ROW_INSET_CLASS`; WIP and column header share the inset                                                                     |
| **`StickyListHeader`** | Sticky title _inside_ a scrolling list (`WORKING COPY` groups, etc.) | `h-9` pane / group under it — not PaneHeader                                                                                                            |
| **`SearchInput`**      | Filter/search field with glyph + clear                               | `h-7`, `border-border`, `bg-surface`, `shadow-sm`                                                                                                       |
| **`ToggleButton`**     | Ghost icon on/off (filter, tree, wrap, reorder)                      | `pressed` → `text-primary` only, no fill                                                                                                                |
| **`PaneEmpty`**        | Empty-pane blank                                                     | mark + title + one line                                                                                                                                 |

New column top chrome → import `PaneHeader`. Misaligned edges → someone overrode `p-1.5`; fix the call site, do not fork padding.

### Spacing decision

1. Classify the space: workspace structure, shared component chrome, or feature content.
2. Workspace edges and pane alignment use the 6px compact rhythm (`island`, `p-1.5`, `px-1.5`). Ordinary siblings prefer CSS `gap`; a resizable seam uses `ResizeSeparator` as its only gap.
3. Shared component chrome keeps the primitive's padding. Do not copy its numbers into callers or override the same spacing property from global CSS.
4. Prefer symmetric padding and content-sized containers. Keep a fixed height only for a behavior/rendering contract such as virtualization, SVG lanes, or calibrated scrolling; name the shared constant.
5. Search sibling implementations before changing spacing. Graph row, WIP row, and graph column header are one alignment set and move together.

## Theme class names

Atomic tokens are forbidden in components and call sites. That means Tailwind scale steps and raw numbers: `bg-primary/10`, `opacity-50`, `rounded`, `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-[8px]`, and hex. Paint with a role utility (`bg-list-selected`, `rounded-button`, `rounded-island`, `rounded-kbd`). If none exists, add a family token and map it in `theme.css`. Do not finish a screen with an atomic token. Full rule: [AGENTS.md](../../../AGENTS.md). `tests/unit/themeAtoms.test.ts` fails when the count goes up — lower the ceiling, do not raise it.

## Mode axes (combination gate)

A toggle is not a feature island. Before shipping a change that sits under
orthogonal modes, **list the axes that share the surface**, then for each axis
the change can interact with, name one crossed outcome that must still hold.
Do **not** invent an N×M unit matrix — that feels thorough and still misses the
product rule (whole-file Diff once "proved" expand/EOF while silently killing
hunk checks).

### How to run the gate

1. **Name the axes** for the surface you touched (table below, or add a row).
2. **Cross, don't multiply** — for each axis that can change the meaning of
   your patch, write one sentence: _under X=on, Y must still …_. If you cannot
   name the sentence, you have not designed the interaction.
3. **Demo must hit the crossed shape** — `demo.ts` reaches the axis combo that
   would fail the sentence. Old code must render it differently.
4. **Unit locks the seam** — one assert on the shared gate / paint function
   (e.g. `hunkStage` is not cleared by `fullFileDiff`), not a cartesian table.
5. **How to test** for the human: path through each named cross in
   `bun run dev` / `tauri:dev`. That is the regression, not "I wrote 12 cases."

### Product axes (extend when a surface grows a new toggle)

| Surface                  | Axes                                                                                                                                                                               | Invariant examples (paint ≠ capability)                                                                                                                                                                                                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Diff**                 | `inline`/`split` · wrap · whole · word · ignore-whitespace · image (`2-up`/`swipe`/`onion`/`difference`) · WC sides (unstaged/staged/**mixed**) · target (WC/commit/range/history) | Whole fills context; it does **not** disable hunk/line stage. Mixed + whole stays filled after a hunk check. Ignore-whitespace may disable stage (indexes diverge) — say so explicitly. Image modes are paint only: an added image has no switch but still shows the checkerboard and pixel size; inline/split does not hide the switch. |
| **Working Copy / Files** | staged filter · tree/list · selection · conflicted                                                                                                                                 | Stage actions still make sense under tree + filter; conflicted rows keep resolve path.                                                                                                                                                                                                                                                   |
| **Graph**                | lane density · WIP · detached · multi-select / range · side-lane MultiDiff                                                                                                         | Side-lane MultiDiff does not invent a second inspector; WIP row shares graph inset.                                                                                                                                                                                                                                                      |
| **Blame / History**      | rev · whole-file Diff follow · wrap · ignore-ws · word · view                                                                                                                      | History shares `DiffOptionsToolbar` + the same UI-store paint axes as Diff; whole-file stays its own toggle.                                                                                                                                                                                                                             |
| **Workspace chrome**     | theme · accent · island focus · tip frame                                                                                                                                          | Tokens, not hex; focus ring not clipped by `overflow-hidden`.                                                                                                                                                                                                                                                                            |
| **Forge / remotes**      | https/ssh · multiple remotes · ahead/behind                                                                                                                                        | Push/pull target follows selected remote, not a hard-coded origin.                                                                                                                                                                                                                                                                       |

Paint / view modes change **how** something is shown. Capability gates
(stage, discard, check) change **what the user can do**. Never silently couple
them unless the engine cannot support the combo — and then tip why.

## Demo fixtures (`bun run dev`)

Synthetic repo: `apps/desktop/src/core/demo.ts` (also what Playwright hits). **Every `feat` and `fix` ships the fixture that shows it** — `bun run dev` has to be able to reach the new behavior. Do not only verify on `tauri:dev`.

A fixture that the change cannot distinguish itself from is not coverage. Before calling it done, ask: with this fixture, does the old code render something visibly different? If no, the fixture proves nothing — reshape it. (Conflict side pairing shipped against four demo conflict blocks that all degenerated to the old index zip, because no block had a line that appeared on both sides.)

Leave a unit test pinning the fixture's shape, not just its presence, so it cannot drift back into proving nothing.

| Need to see                                                       | Fixture                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Edit remotes, protocol chip, **Push to / Pull from / Fetch from** | `demoRemotes`: `origin` (https) + `upstream` (ssh), plus `upstream/main` in `demoBranches`                                                                                                                                                                                                                                                                               |
| Status bar ahead/behind + last fetch                              | Recents: `bayon` `main` 2↑0↓, `temple-ui` `beta` 4↑0↓, `notes` `main` 0↑0↓ (clean working tree, openable). `api-gateway` is recents-only (**folder missing**, no git snapshot). Checkout follows the branch. Last fetch is seeded.                                                                                                                                       |
| `#N` issue links / chips in the graph, inspector, file history    | HEAD `DEMO_ISSUE_SUMMARY` (`#68`); some `SUBJECTS`; a body with `Closes #67` / `Fixes #12 and #13`                                                                                                                                                                                                                                                                       |
| Large Diff / Show Diff                                            | `demoLargeFileDiff` / the Yarn delete commit                                                                                                                                                                                                                                                                                                                             |
| Conflict resolver + Continue/Abort merge                          | `demoRepo.state: 'merge'` + conflicted rows in `demoStatus` + `demoConflicts()` (Abort / resolve-all → clean). Re-seed via Merge `feature/lanes`.                                                                                                                                                                                                                        |
| Stage / Unstage / Discard in Working Copy                         | Every writer takes the **repo path first**: `demoStageFile(repo, file)` / `demoUnstageFile` / `demoDiscard*` / `demoStageHunk(repo, file, hunkIndex)`. They mutate `demoWorld(repo)`, the live Working Copy for that repo. `demoStatus` is a view of the bayon world. Never rebuild a repo's rows from a seed per read — that swallows the write.                        |
| Status kind matrix                                                | conflicted, typechange, staged `new`, submodule (`vendor/libfoo`), image (`assets/logo.png`), binary (`vendor/tool.bin`)                                                                                                                                                                                                                                                 |
| Image / binary Diff gates                                         | `demoImageDiff` (`assets/logo.png`: transparent 96×40 vs solid 64×48, unequal bytes), `demoSvgDiff` (`assets/wordmark.svg`: 120×80 circle vs 80×96 square), and `demoAddedImageDiff` (`assets/mark.png`, one side) / `demoBinaryDiff` via `demoFileDiffFor`                                                                                                              |
| Multi-file commit / range / PR preview Diff                       | `demoCommitDiff()` returns text + image + binary. **Do not** spread one `demoFileDiff` and only rewrite `path` / counts — that paints the same hunk on every file.                                                                                                                                                                                                       |
| Side-lane MultiDiff                                               | Click the `feature/lanes` tip (`demoSideLaneMultiDiffOid`). `isDemoMultiDiffCommit` → `demoCommitDiff(oid)` built with `demoStatusDiff`: one status per file, unique paths. Cover mixed modify (`demoFileDiff`), `new` (additions only), `deleted` (deletions only), modified additions-only, modified deletions-only, `renamed` (`oldPath` set), plus image and binary. |
| Unpushed tag ↑                                                    | `release-candidate-for-the-big-migration` only (`v0.3`/`v0.4` treated as on origin)                                                                                                                                                                                                                                                                                      |
| Multi-stash Manage                                                | `demoStashes` index 0 + 1; `demoStashFiles(1)` distinct paths                                                                                                                                                                                                                                                                                                            |
| Detached HEAD                                                     | `demoCheckoutDetached`                                                                                                                                                                                                                                                                                                                                                   |
| Forge issues list                                                 | `demoForgeResponse` `/issues` → #68 + #113                                                                                                                                                                                                                                                                                                                               |

New IPC: both `invoke` and a `demoXxx` in that file (`angkorgit-frontend`).

### MultiDiff contract

Side-lane Graph commit opens MultiDiff in the File dock. The current branch stays Inspector → single Diff. Both layouts drop the Inspector column while MultiDiff is open (Graph | File dock). The Graph row is the selection. Do not repeat a branch chip, hash, or summary in the dock, and do not add a second header that copies the current file — the stack section (`FileLabel`) is the file. Selected section is `bg-list-selected`.

Toolbar matches Diff, tools only: side-by-side, word diff, wrap, one collapse toggle (icon swaps), `[` / `]` file step, close. Wrap shares `wrapLines`. Each stacked file passes its scroll parent as `scrollRef`. Text diffs paint only through the virtual list, so a section without that parent has nothing to virtualize and the wrap toggle never reaches it.

Sticky file title sits on an opaque `bg-surface` plate. `animate-locate` is translucent and will show the diff through the bar. Line stacks (file sections, hunk headers, expand bars): the first item has no top rule; later items are full-bleed `border-t` + `border-b`, no radius, no side borders.

## Issue first (this repo)

**Do not always create an issue.** Judge first (`bayon-ship-gate`; optional `/bayon-hotfix` / `/bayon-feat` / `/bayon-fix`).
- **No ticket** — the branch has not been pushed and the change is ours. Not a bug. Rewrite the unpushed commit.
- **Ticket** — new capability (`/bayon-feat`) or a defect that **originated in upstream** (`/bayon-fix`). Those hang on a [noyobo/bayon](https://github.com/noyobo/bayon) issue.

GitHub's own linking closes issues; there is no local ship-record ritual.
- **Issue** — one intent: the problem and its acceptance, not the patch.
- **PR** — one branch per issue, and the body carries the closing keyword: `Closes #12`, `Fixes #12`, `Resolves #12` (`close` / `fix` / `resolve` plus past tenses, any case, `Closes: #12` works too). Up to ten issues per PR, each with its own keyword.
- **Merge into `main`** — that is what closes them. GitHub reads the keywords **only** when the PR targets the default branch, which is `main`; a PR into any other branch links nothing. `main` is the only long-lived branch: work goes on a short branch per issue, and the closing keyword belongs on that PR.
- **Landed without a PR** (a direct commit on `main`, a hotfix already pushed) — close it yourself with a comment naming the commit. That is the only manual close.
- **Parent / epic issues** keep their checklist: PRs say `Follows #N`, never a closing keyword.
- `unpushed` is **retired** as a lifecycle marker. A local branch is not a state an issue tracks; linking a PR already moves the issue to In progress / In review, and the assignee says who is on it.

### Search before create (no duplicates)

1. Search **open and closed**. Hit on the same intent → **comment** on that issue (or reopen if closed and still needed). **Never** open a second ticket for the same topic.
   `gh issue list --state all --search "KEYWORDS"`
2. Same theme already has a parent (e.g. borrow research `#35`, one terminal epic) → comment / checklist there; do not splinter into near-duplicate `fix:` / `feat:` / `style:` tickets.
3. Side-fix found while implementing `#N` → fold into `#N` (same commit or a follow-up commit still `(#N)`). Do **not** mint a new issue for polish, instrumentation, or a one-line guard discovered mid-work.

### When to skip a ticket

- Unpushed work we introduced (wrong menu, leftover chrome, follow-up on a local commit). Not a bug. No `gh issue create`. Rewrite that commit.
- Typo / format-only `chore`
- Pure follow-up inside an existing open issue's scope
- Duplicate of an existing issue (comment instead)

### Create (only on a real miss, and only after they say yes)

**`gh issue create` needs the user's go-ahead this turn, every time** (`bayon-ship-gate`). Finding no duplicate is not the go-ahead. Show the draft — title, labels, one-line body — and wait. Declined → code without a ticket and leave the commit without `(#N)`. `gh issue comment` on an existing issue does not need the ask.

On the go-ahead: `gh issue create`. English title/body. **Title prefix** like commits: `feat:` / `fix:` / `docs:` / `refactor:` / `chore:` / `research:` — pick by intent.

**No foreign URLs** in this-repo issues, PRs, or comments (`no-upstream-links`). Only `noyobo/bayon` links and `#N`. Compare with product names / versions / SHAs in plain text. Do not paste `cheat2001/angkorgit` or any other `http(s)` — even if asked.

**Labels** (pick one primary + domain + ownership):

| Kind      | Labels                                                                                                                                                                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type      | `enhancement` \| `bug` \| `documentation`                                                                                                                                                                                                                                                                            |
| Domain    | `diff` `workspace` `files` `chrome` `blame` `inspector` `graph`                                                                                                                                                                                                                                                      |
| Ownership | **`upstream`** — bug/behavior that belongs in `cheat2001/angkorgit` or that we must sync from/to them (e.g. Rust/libgit2 engine). File the upstream discussion via `angkorgit-issue` when ready; this-repo issue stays the fork-side record. **`fork`** — intentional personalization we will **not** push upstream. |
| Status    | GitHub's own issue status (In progress / In review, set when a PR links) plus the linked PR — no `unpushed` label                                                                                                                                                                                                    |

Do not leave ownership ambiguous on engine/`bug` tickets — add `upstream` or `fork`.

End the body with:

```
> Co-authored-by: Cursor <cursoragent@cursor.com>
```

Then code. Ticketed `feat` / `fix` subjects end with `(#N)`. Unpushed corrections do not.

Filing on `cheat2001/angkorgit` is a **discussion**, not this gate — `angkorgit-issue`.

## Feature

0. New capability → **`/bayon-feat`**, issue first (above). Follow-up on that unpushed work → no new ticket.
1. Grep first. Duplicate menu items / helpers / chrome already exist (`FileActionsMenu`, `toastOutcome`, `PaneHeader`, `SearchInput`, `ToggleButton`, `StickyListHeader`).
2. **Accessibility from day 1** (details in `angkorgit-frontend` + Quality-Checklist §1):
   - Interactive non-semantic nodes: `role`, `tabIndex`, `aria-label`, Enter/Space `onKeyDown`.
   - Truncated / ellipsized text (paths, labels): expose the **full** string to AT (`sr-only` or `aria-label`). Hide the clipped visual with `aria-hidden`. Do **not** rely on native `title` for a11y — it is weak for keyboard/SR and doubles with `Hint`.

- Mouse tip for the full string: wrap with `Hint`, not `title={…}` on the same node. Disabled buttons still tip because `Hint` wraps a hittable span — put the unlock reason in `label`.
- Repo-relative paths: `FilePathLabel` (owns SR full path) + caller `Hint` (owns hover; Diff header `side="left" align="start"`, inspector file lists `side="right" align="start"`; use `triggerClassName="min-w-0 flex-1"` when the path row is a flex child) + `FileListRow` `aria-label={path}`.
- Prove attributes with a unit source assert (`tests/unit/accessibility.test.ts` pattern), not a new E2E.
- **No empty Tab beat.** A stop with `outline-none` and no `focus-visible` paint lands nowhere the user can see. If a child control is already a stop, the shell is `tabIndex={-1}`. If the shell is the only stop (graph, commit files), it draws an inset ring. Checkboxes use one outside gray ring in every state. Lock it in `tests/unit/focusIndicators.test.ts`.

3. New git op? Touch the full IPC stack (see `angkorgit-frontend` + `angkorgit-engine`).
4. Column top strip? Use **`PaneHeader`** (`p-1.5`, content-sized) — see vocabulary above. Do not invent a fixed header height or another inset.
5. Unit test first in `tests/unit/{name}.test.ts`. E2E only if a critical user journey changed.
   5b. **Mode axes** — if the surface has toggles, run the combination gate (above) before calling it done.
6. **Demo fixture** in `demo.ts` so `bun run dev` reaches it — including the crossed shape from 5b — and one that the old code would render differently (see Demo fixtures above).
7. User-facing? `CHANGELOG.md`.

## Bug

0. Originated in upstream → **`/bayon-fix`**, issue first. Unpushed fork leftover → **not a bug**, `/bayon-hotfix`, no ticket.
1. Root cause, not timeout/retry. E2E "not found" → missing `role` 99% of the time. Screenshot, then fix the attribute.
2. Failing unit test first. Patch the shared function, not one caller.
3. **Demo fixture that reproduces it.** If `bun run dev` could not hit the bug, the fixture was missing the shape that triggers it — add it, so the next regression shows up in demo mode. Prefer the **crossed** shape (mode × action), not the happy singleton.
4. Recurring pattern → add a line to `docs/Quality-Checklist.md`.

## Test pyramid

能下沉的下沉. Attributes, structure, pure logic → unit. User journey → E2E (`getByRole`, not CSS class). Never add E2E for implementation details. Never replace the mode-axes gate with an N×M unit matrix — lock the seam invariant, demo the cross.

E2E must hit a **production** build on `:1420` (`docs/E2E-TESTING.md`). Rspack lazy compilation in `dev` 404s chunks.

## Commits

**Do not read `git log` to re-derive the style — it is here.**

English. `<type>: <description> (#N)` when there is a ticket (`feat` `fix` `refactor` `style` `test` `docs` `chore`; scope optional, e.g. `feat(design-system):`). Ticketed `feat` / `fix` without `(#N)` means the ticket is missing. Unpushed corrections omit `(#N)` and rewrite the local commit.

When a commit resolves **more than one** ticket, list every number it closes in the `(#N)` suffix — do not fold them into a single number or leave one off. Write `(#84, #85, #86)` (comma list) or `(#108–#112)` (en-dash range) so each issue is traceable; a ticket referenced only as `(#N, #M)` or a range must still count as _linked_, not missing. A fix that lands inside another issue's commit (e.g. the autostash restore shipped with the branch-switch commit) gets its own `#N` in that suffix or, if already pushed, a closing comment on the orphaned issue pointing at the commit — never a silent omission.

`(#N)` is a trace for `git log`, not a closure: GitHub closes from the PR keyword. A commit message may carry `Closes #N`, but that only fires when the commit reaches the default branch.

Style (matches the repo log; no need to check):
- Subject lowercase after the colon, ≤ ~72 chars, no trailing period. Descriptive, not just "add X" — say what it does (`refactor: one Stepper for every previous / next control`).
- Body optional; add it for non-trivial changes. Wrap ~72, say **why** + what collapsed; bullets for multi-part diffs.
- **No trailers in the commit message** — no `Co-authored-by:`, `Generated with`, or `🤖`. (Co-authored-by belongs only in a new issue's body, not commits.)
- The pre-commit hook (husky → lint-staged → biome) auto-formats and re-stages, so the commit already holds the formatted bytes. `-F -` heredoc is fine.

Commits in the upstream checkout follow **Upstream checkout** above. The trailer ban is [docs/Upstream.md](../../../docs/Upstream.md).

## Git remote (hard)

`git push` and new branches need an explicit ask this turn. Issue comments and image uploads do not.
- **Never** `git push` (including `--delete`, `-u`, force) unless this turn says push / open PR.
- **Never** create a branch, local or remote (`git checkout -b`, `git switch -c`, `gh api …/git/refs`) unless this turn asks for that branch.
- **Do** comment on this-repo issues (`gh issue comment`) and upload screenshots onto the issue. That is not a push.
- **Do not** host those PNGs by putting them in git (`create_or_update_file`, `push_files`, a shots branch, Contents API). The issue attachment is enough.

Work stays local until **they** push. The issue is not a label to flip: the linked PR, and the `Closes #N` in the PR that targets `main`, carry the state.

## Forbidden

- Hex colors in components (tokens only: `bg-surface`, `text-foreground`)
- Hand-rolled column top chrome instead of **`PaneHeader`** / overriding its `p-1.5`
- `console.log` / `any` without a reason
- Interactive `<div>` without role/aria/keyboard
- Native `title` on a node that already has `Hint` for the same string (double tip; `title` is not an a11y substitute)
- Truncated UI text with no full-string path for AT (`sr-only` / `aria-label`)
- New E2E for non-critical paths
- Shipping a `feat` / `fix` with no demo fixture, or one the old code renders identically
- Shipping a toggle/paint change without the **mode axes** gate (crossed outcome unnamed, demo never hits the cross)
- `gh issue create` without the user's go-ahead this turn
- Inventing docs that are not in `docs/README.md`
- Chinese in source (code, comments, UI copy). This-repo issues, PRs, and comments are English only.
- `git push` or a new branch without an explicit ask this turn. Issue comments and issue image uploads are fine.
- `git show upstream-main:` or branching from `upstream-main` in this repo. Upstream path is `UPSTREAM_CHECKOUT` in `.env.local`.
