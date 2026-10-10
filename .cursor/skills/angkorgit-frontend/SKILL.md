---
name: angkorgit-frontend
description: >-
  Bayon React 19.x / IPC / demo UI patterns: dual-path ipc.ts, demo.ts,
  design tokens, accessibility, Zustand stores, Tip Frame boot path (lazy panes,
  no barrel leaks), View Transitions. Use when editing apps/desktop/src,
  packages/core, packages/design-system, CommandPalette, DiffViewer, adopting
  React 19 APIs, adding a frontend command/demo stub, or wiring imports that
  might hit cold start. Local React release notes: docs/react/. Boot rule:
  .cursor/rules/boot-path-components.mdc.
---

# Bayon frontend

This skill is the Bayon tree. A file under `UPSTREAM_CHECKOUT` follows `angkorgit-workflow` → Upstream checkout. Do not apply the rules below there.

UI work in **demo mode** (`bun run dev`) unless the bug is Tauri/libgit2-only.

## React 19.x

Pinned: **`react@19.3`**. Before adopting a new 19.x API (View Transitions, Activity, `useEffectEvent`, Actions, …), read the local mirrors in [`docs/react/`](../../../docs/react/README.md) — start with that README’s **Bayon usage** table, then the matching release note (`19.3.0.md`, `19.2.0.md`, …). Do not invent patterns from memory when the note is in-tree.

**React Compiler (in use):** Enabled via `jsc.transform.reactCompiler: true` in `apps/desktop/rspack.config.js` (`builtin:swc-loader`). Do **not** add `useCallback` / `useMemo` / `React.memo` by default — the compiler memoizes. Keep a hook only when you need a stable identity the compiler cannot infer (rare; e.g. some external lib APIs), or for expensive pure work that is clearly not a React component/hook boundary. Prefer plain functions and inline handlers. Virtual painters that call `getVirtualItems()` must start with `'use no memo'` — the compiler caches that call on the stable virtualizer instance, so the first window never scrolls.

**Activity / useEffectEvent:** Available; use only when the 19.2 note’s problem matches (keep hidden UI state / Effect-event without re-subscribe). Not a default for every conditional pane.

## IPC is the seam

`apps/desktop/src/core/ipc.ts` is the only frontend→backend boundary.

Every new command needs **both** branches:

```typescript
async fileBlame(path: string, file: string, rev?: string | null): Promise<FileBlame> {
  if (!isTauri()) {
    await delay(150);
    return demo.demoFileBlame(file, rev ?? null);
  }
  return invoke('file_blame', { path, file, rev });
}
```

- `isTauri()` false → `demo.ts` synthetic data (Playwright + `bun run dev`)
- Repo-shaped UI needs a fixture in `demo.ts`. Remotes: `origin` (https) + `upstream` (ssh). Issue links / chips: HEAD summary `(#68)` and a body with `Fixes #12`. Large diffs: the Yarn delete commit. Recents: `bayon` 2↑0↓, `temple-ui` 4↑0↓, `notes` 0↑0↓ (clean, openable), `api-gateway` folder-missing (no git snapshot). Conflicts: seeded `merge` state + conflicted status rows (Abort clears). Stage/discard mutate status. Image/binary paths + multi-file `demoCommitDiff` (side-lane stack uses `demoStatusDiff`, not one cloned hunk). See workflow skill demo table and MultiDiff contract.
- Command name = Rust fn name (`file_blame`)
- `demo.ts` module-scope names must be unique: `bun test` parses the whole file and **rejects a duplicate declaration** even though rspack (`bun run dev`) tolerates it. PR/forge fixture builders are `demoPullRequest` etc. — never collide with network stubs like `demoPull`.
- Args camelCase, match `#[tauri::command]` params (`path`, `file`, `rev`)
- Pausable git ops return `OpOutcome` (`ok` | `conflicts` | `up_to_date` | `fast_forward`), not thrown errors. Surface with existing `toastOutcome()` from `@/shared/toastOutcome`

Shared domain types live in `@bayon/core` (`packages/core/src/git/types.ts`). Keep them in sync with Rust `serde(rename_all = "camelCase")` structs.

## Where UI goes

| Kind | Path |
| --- | --- |
| Feature UI + local store | `apps/desktop/src/features/<domain>/` |
| Shared chrome | `apps/desktop/src/components/` |
| Global UI/workspace | `apps/desktop/src/features/ui/store.ts` (Zustand + persist) |
| Repo state | `apps/desktop/src/features/repository/store.ts` |
| Domain cache | `apps/desktop/src/features/<domain>/store.ts` (session, no persist) |
| Pure logic | `packages/core/src/` — unit-test here, not in JSX |

## Boot path / Tip Frame (cold start)

First paint is a **host tip**: Rust injects `__BAYON_BOOT__` (HEAD commit for the workspace tab) before the bundle runs. The native window stays **hidden** until `#boot-shell` is in the DOM, then `reveal_main_window` / `bring_main_to_front` raises it (Desktop-style: hide the wait). `index.html` paints a **toolbar + island shell** from a layout stamp or standard defaults (ADR-0023). When the stamp has a tip, the shell paints that HEAD row and toolbar repo/branch labels **above** a transparent `#root` — same tip identity, earlier pixels, actually visible. Inspector / Diff / Terminal plates stay empty; no invented WIP / `FileStatus`. React Tip Frame still takes over the live Graph (`logFirstPaint` removes the shell). The stamp is **tip identity** (ADR-0020): `hydrateTipFrame` opens `boot.path` without re-running `startupRepositoryPath` against zustand tabs. Anything statically imported from `main.tsx` → `App` → workspace chrome is **parse time before the live row**.

Agent rule (file-scoped): [`.cursor/rules/boot-path-components.mdc`](../../rules/boot-path-components.mdc). Ship record: [#116](https://github.com/noyobo/bayon/issues/116).

**When writing or wiring a component:**

1. Ask: does the tip frame need this module? If no → `React.lazy` / dynamic `import()` at the pane or dialog boundary, not a static import from `App`, `RepositoryPage`, `Toolbar`, `WorkspaceLayout`, or Graph chrome. `CommitGraph` peels Find / Hover / ops (ADR-0021); menu handlers and Toolbar ops load on use.
2. Share a constant or shortcut without pulling the panel: tiny sibling file (`commitShortcut.ts`, `editorClose.ts`), not a static import of `WorkingCopyPanel` / `EditorPanel`.
3. Heavy libs stay pane-local: Tabster via `@bayon/design-system/focus` **inside** Editor / Terminal / PanelsDialog; framer-motion only under `ReducedMotion` inside that pane; Select from `@bayon/design-system/select`. Do **not** re-export those from the design-system barrel.
4. Toolbar / StatusBar / TabStrip arrows use `useArrowFocusGroup` from the barrel (`arrowGroup.ts`) — not Tabster.
5. Never invent Working Copy `FileStatus` for the tip. WIP uses real `status` or stamp `dirty` only. When stamp `dirty` is unknown (`null`), Tip Frame still **selects** Working Copy (`selectedOid` null + `provisionalDirty`) so Inspector does not flash Commit details; the WIP row and file list wait on `status`, then `selectHome` keeps WIP or moves to HEAD. Do not cover a provisional / same-path open with the Logo draw-loop veil. **直出, not splash:** do not restore a cold-start `SplashScreen`, fixed minimum splash hold, or brand logo animation to mask an empty wait — hide until tip shell, then reveal. Preview only: `?holdBootShell=1` keeps `#boot-shell` after React (and seeds a demo tip in the browser when `__BAYON_BOOT__` is absent).
6. Welcome stays the empty-state screen (no repo); it is lazy. Do not put it back on the boot graph. Nav is `useNav` (`/repo` \| `/welcome`), not react-router. Finish-open is `resolveStartupOpen` (ADR-0022) — tip path opens immediately. Window canvas + island: `rememberWindowChrome` stores follow-system pair canvases **and** island hexes; Rust picks the live OS side (`NSApp.effectiveAppearance`) before create and injects canvas/island/`color-scheme` without pinning the window theme when following the OS (a pin makes `matchMedia` echo yesterday; locked themes still set `theme`). Desktop follow-system re-reads that through `system_theme` on launch, wake, and activate — not `win.theme()` and not `matchMedia`. Missing chrome uses dusk/dawn swatch defaults from `bootChromeDefaults` / `window_boot`; island is forced to contrast with canvas so `#boot-shell` plates are visible. `index.html` paints `--boot-canvas` / `--boot-island` and `#boot-shell` (above a transparent `#root`) from `rememberBootLayout` / `window-layout.json` or standard defaults (ADR-0023), filling tip + chrome labels from `__BAYON_BOOT__` when present (`bootShellContent.ts` + inline script), then invokes `reveal_main_window` (retries if `__TAURI_INTERNALS__` is late). Theme class stays in `bootTheme`. Do not paint an opaque background on `#root` during boot — that covered the tip shell. Do not `@apply bg-canvas` on `body` — that flashed the hardcoded `theme-angkor-dusk` over the boot canvas when CSS loaded. Do not draw island geometry on the native window — `background_color` is one solid fill only.
7. rspack: keep `splitChunks.vendor.chunks: 'initial'`. Do not flip vendor to `chunks: 'all'`. Prefer shrinking the import graph over new optimization knobs. Packages: `"sideEffects": false` (or `["**/*.css"]` for design-system).
8. Do not wrap the tip in ViewTransition + Suspense “loading sequence” for fonts/images — that delays paint; fonts are `@fontsource` CSS in `main.tsx`.

**Boot-path files (treat imports as costly):** `main.tsx`, `app/App.tsx`, `app/bootFrame.ts`, `app/bootTheme.ts`, `app/bootLayout.ts`, `app/startupOpen.ts`, `features/ui/WorkspaceLayout.tsx`, `components/Toolbar.tsx`, `features/graph/CommitGraph.tsx`, repository / graph / ui stores used at hydrate. Pre-React tip labels: `app/bootShellContent.ts` (mirrored in `index.html`, not imported by the boot graph).

**Prove structure in unit tests** (source-string / import asserts), same pattern as `tests/unit/startupRepository.test.ts`, `bootFrame.test.ts`, `workspaceFocus.test.ts`, `graphTipPaint.test.ts`, `startupOpen.test.ts`.

Zustand: read with a selector (`useUi((s) => s.dialog)`). Event handlers use `getState()`. Dialog forms and view-scoped fetch stay in `useState`. Do not subscribe to a whole store (`useUi()`). File name is `store.ts`, not `*Store.ts`. Shared IPC lists (editors, hosting accounts) are Zustand, not ad-hoc listener sets. Native menus that need a branch pick call `useUi.getState().openPalette('merge' | 'rebase' | 'squashMerge' | 'compare')` — CommandPalette reads `paletteIntent`. Do not toast a stub. The workspace is Changes / History (`previewSurface`, session-only, reload starts on Changes — ADR 0026). StatusBar Reset layout restores pane proportions via `workspaceLayoutResetRequest`. Not Settings. State seams (see `apps/desktop/CONTEXT.md`): Graph selection writes via `subjectFollow` (`select` / `setSelection`); Graph scope via `graphScopes` (not UI persist); File dock open/close via `fileDock`; Repo open side effects via `repoSession`; focus seq consume via `focusRequest`; layout transit via `workspaceNavigation`.

Reuse: `ContextMenu` (right-click, always compact), `FileActionsMenu`, `FileLabel` / `FileMenuLabel` (type icon + path; menu subject wraps `FileLabel`), `CommitMenuLabel`, `PaletteShell` / `paletteRowClass` (Alfred search field + icon wells; selected row is `bg-list-selected` — Manage Tags/Stashes/Worktrees are thin adapters over this shell), `confirm.tsx` / `createPromptStore` + `usePromptHost` (Promise ask hosts), `PathTip` (path hover: Hint + PathTipLabel + tip class — list rows default `side="right"`; Diff/Blame headers `side="left"` + `triggerClassName="min-w-0 flex-1"`), `StickyListHeader` / `stickyGlassClass` (frosted sticky pane/group titles + `stickyListScrollPt`), `PaneHeader` / `paneHeaderClass` (content-sized column top chrome: `p-island` + `bg-transparent` + `border-b border-border-subtle` — Graph / Inspector / Diff / Terminal; do not override height or padding), `IslandPanel` / `islandPanelClass` (`rounded-island bg-island shadow-island` tool windows on `bg-canvas`), `EditableShell` (one editable-focus frame around a compound editor), `FormField` (label → control, `gap-field`; Settings `Field` wraps it with search highlight), `ChoiceCard` (equal-weight DialogBody options), `useListFocus`, `useShortcuts`, `SplitButton` (primary action + menu; Open in Editor/Terminal share `runOpenInTool` / `openInToolMenu`), `SearchInput` (h-7, `border-border` + `bg-surface` + `shadow-sm`, outer focus halo, clear — file lists / welcome / dialogs), `InputClearButton` (clear alone when the field is custom — Graph find, cmdk palettes), `compactActionClass` / `compactDangerActionClass` (dense text actions — always a hover plate). Grep before adding a menu item. Button-triggered menus that should match use `DropdownMenuContent compact`.

## Accessibility (required)

E2E uses `getByRole`. Interactive non-semantic nodes need all four:

```tsx
<div
  role="button"
  tabIndex={0}
  aria-label="Clear filters"
  onClick={handleClick}
  onKeyDown={(e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  }}
>
```

**Named actions (a11y, not polish).** Screen readers and menu lists that only say "Delete" / "Add" are ambiguous when every row has one. Visible label, `aria-label`, confirm title, and confirm button must **name the object**: `Delete tag`, `Delete branch`, `Drop stash`, `Delete file` — not lone `Delete`. Same for create: `Create tag` with `TagPlus`, not a bare `+`.

**Icons follow the same rule:** prefer noun+verb lucide marks (`GitBranchPlus`, `TagPlus` / `TagMinus`, `FolderPlus` / `FolderMinus`, `ArchiveX`, `CloudOff`, `Eraser`, `FileX`, `UserMinus`) over bare `Plus` / `Trash2`. Custom `TagPlus` / `TagMinus` live in `components/` because lucide has no tag± pair.

**Truncated text** (paths, long labels): AT must hear the full string, not `…`.

| Layer | Do | Don't |
| --- | --- | --- |
| Screen reader | `sr-only` full string, or `aria-label` on the control; clipped visual `aria-hidden` | Expect native `title` to save you |
| Named delete/create | `Delete tag`, `aria-label="Delete README.md"` | Bare `Delete` / `aria-label="Delete"` on every row |
| Mouse hover | Wrap with `Hint` (singleton `HintOverlay` inside `TooltipProvider` — one tip slides between anchors, 400ms first open / 300ms skip when hopping). Hint wraps a span so **disabled** children still tip — put the unlock step in `label` (e.g. `Select files to commit`). App-wide mute while dragging: `useUi.setHintsSuspended(true)` → `TooltipProvider suspendHints` (do not drill `disabled` per tip). Placement by role: toolbar icons / status bar → default `top`; Diff/Blame header paths → `side="left" align="start"`; inspector file-list paths (Working Copy / Commit Details) → `side="right" align="start"` (left falls back to top and covers sibling rows); left gutter → `side="right"`; right-column row-end actions → `side="left"`. Tips: fill + Radix arrow + `filter: drop-shadow` (hairline + lift wraps tip and arrow together — not `border` / `box-shadow`, which leave arrow seams). Rich Graph commit hover stays on Radix `Tooltip` + `TooltipArrow`. | Put `title={same}` under that `Hint` (double tip); mount a per-control Radix `Tooltip` for ordinary Hints; import `useUi` inside design-system `Hint`; hand-draw stroked SVG arrows to match a tip border |
| Repo paths | `PathTip` around `FileLabel` / `FileListRow` (owns Hint + PathTipLabel; Diff/Blame headers `side="left"`, inspector lists default `side="right"`; override `triggerClassName` only when needed). Context menus use `FileMenuLabel`. Dense lists use `FileListRow`. Row `aria-label={path}` | Hand-roll basename/dirname; compose `Hint`+`PathTipLabel`+`pathTipClassName` by hand; path tip with default `top` (covers sibling rows / toolbar) |

Prove it with a **unit** test that reads the source (`tests/unit/accessibility.test.ts` pattern), not a new E2E.

Repository keyboard focus follows [ADR 0015](../../../docs/adr/0015-semantic-workspace-focus.md). Tab / Shift+Tab use native DOM order between controls; Go to Panel provides explicit Graph / Inspector / File-view / Terminal jumps. Arrows stay inside the Composite that owns their axis and stop at its boundary—never infer a cross-panel target from geometry. Plain Toolbar / StatusBar / TabStrip composites use `useArrowFocusGroup` (local; keeps Tabster off the boot path). Editor, Terminal, and panel jumper mount Tabster via `@bayon/design-system/focus` inside the pane. Graph and virtualized file lists keep their logical cursor. Editor, Terminal, and contenteditable are Tabster-uncontrolled once focused; Radix and cmdk keep ownership of overlays and palettes. DOM focus is the source of truth—never duplicate it in Zustand. Graph / Files delayed follow remains [ADR 0008](../../../docs/adr/0008-file-view-follows-the-list-cursor.md): cursor now, Inspector/FileView after idle. Large text Diffs and Blame paint immediately; lines stay windowed to the viewport — [ADR 0009](../../../docs/adr/0009-large-diffs-wait-for-show-diff.md).

## Visual

### Spacing token roles

| Role | CSS | Tailwind | Use for |
| --- | --- | --- | --- |
| Island / workspace seam | `--island-gap` / `--island-radius` | `p-island` `gap-island` `rounded-island` | Canvas edge, island seams, `PaneHeader` inset |
| Title bar / toolbar plate | `--titlebar-height` / `--titlebar-inset-top` / `--titlebar-pad` / `--titlebar-gap` / `--toolbar-pad` / `--toolbar-gap` | `h-titlebar` `pt-titlebar-top` `pr-titlebar-x` `gap-titlebar-gap` `p-toolbar` `gap-toolbar-gap` | Repo tab row and the toolbar under it. Height and top inset do not change with chrome; macOS traffic lights are native |
| Dense pane chrome | `--panel-pad` / `--panel-gap` | `p-panel` `gap-panel-gap` `px-panel` | Commit box / Working Copy dense stacks |
| Dialog chrome | `--dialog-inset` / `--dialog-gap` / `--dialog-w-*` | `p-dialog-inset` `gap-dialog-gap` `max-w-dialog*` | Form Dialog Header→Body→Footer |
| Form label stack | `--field-gap` | `gap-field` / `FormField` | Label → control (dialogs + Settings Field) |
| Control plates | `--control-hover-a` / `--control-active-a` | `bg-control-hover` / `bg-control-active` | Ghost hover / press / menu flash |

Prefer these over inventing `gap-1.5` / `px-2.5` / `p-2.5` at call sites. Color via tokens only. Theme palette/metadata/pairs live in `themeRegistry.ts`; run `bun run themes:generate` after edits. `themes.css` is generated. `tokens.css` only `@import`s family files under `tokens/`, plus the geometry override `tokens/themes/line.css`. `theme.css` maps those tokens onto Tailwind `@theme` keys.

Call sites must not use atomic tokens: `bg-primary/10`, `opacity-50`, `rounded`, `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-[8px]`, or a hex. Those are Tailwind scale steps, not role tokens. Paint with a role utility (`bg-list-selected`, `rounded-button`, `rounded-kbd`, `rounded-island`). A missing step is a new family token, mapped in `theme.css`. Forbidden list: [AGENTS.md](../../../AGENTS.md). Leftovers are capped by `tests/unit/themeAtoms.test.ts` and must not grow.
- **Island workspace chrome** (WebStorm-style tool windows): shell and columns sit on `bg-canvas`; wrap Graph / Inspector / Diff / Terminal in `IslandPanel` (`islandPanelClass` → `rounded-island bg-island shadow-island`). The Toolbar is the lower half of that plate (`mx-island p-toolbar rounded-b-island bg-island shadow-island`); the draggable title bar uses `h-titlebar` / `pt-titlebar-top` and the status bar stays flush on the canvas. Every seam has one spacing owner: use `p-island` for the canvas edge and prefer `gap-island` between ordinary siblings. In `react-resizable-panels`, add no CSS gap—the `ResizeSeparator` (`w-seam` / `h-seam`, `--seam-size` / `--seam-color`) is both the sole internal gap and the hit strip. Pane headers use `p-header` (`--header-inset`), not that seam. Never stack that gap with adjacent padding, margin, or another separator. Use spacing, not `border-*-subtle`, to separate islands. Shell rails have no hard top/bottom borders. Internal list / diff / hunk rules may still use `border-border-subtle` for scanability. Class `chrome-line` on the document element switches geometry to square plates, no island shadow, and a 1px seam. It also draws `--toolbar-border` under the toolbar and collapses `TabShoulder` with `--island-radius`. It does not change `--titlebar-height` or `--titlebar-inset-top`: the macOS traffic lights are native (`trafficLightPosition`) and stay centered on that row. Keycaps stay on `--kbd-radius`. Settings → Appearance → Chrome calls `applyChrome` to toggle it; `bootTheme` paints the saved choice before React. It does not change `--accent`.
- **Spacing roles, not one magic number:** workspace structure and pane-edge alignment use the compact 6px rhythm (`island` / `p-island`); controls and dense list content keep the shared primitive's own 4/8/12px density. Containers such as `PaneHeader` and Toolbar use symmetric padding and let fixed-size children determine height. A fixed container height is allowed only when behavior or rendering geometry requires it—virtual rows, SVG graph lanes, and calibrated scrolling must keep their shared height constant. Never change one graph row inset without changing WIP and column-header insets with it. One layer owns each spacing property: do not set padding in both a component class and a global selector.
- **Column arrows:** [Column arrows](../../../docs/notes/column-arrows.md). Up and down stay in the list. Left and right move to the named neighbor column when the outline has nothing to do. Do not pick the neighbor from screen position. Do not switch Changes and History with arrows.
- **List plate:** [List style](../../../docs/notes/list-style.md). Changes, commit files, and the graph share scrollport `px-2` plus `ScrollView`'s vertical inset. Row wash is `rounded-list`, not a full-bleed bar. `topFlush` only when a sticky group header already fills the top edge.
- **Focus chrome:** presentation is [Focus and selection](../../../docs/notes/focus-interaction.md). Every Tab stop paints on `:focus-visible`. `outline-none` needs a replacement (`focus-visible:ring`, `bg`, or `border`). A shell that only routes arrow keys is `tabIndex={-1}` when a child is already a tab stop — a silent shell in front of that child is an empty beat. A composite whose rows are `tabIndex={-1}` keeps one stop and that stop draws an inset ring; the selection wash is the arrow cursor, not proof that Tab arrived. Do not add an island-sized overlay. Filled controls (primary and danger buttons, every checkbox state) use the neutral `--ring`, drawn outside the box when the control sits at least the ring width inside the clip. Checkboxes use that same outside gray ring whether checked or not. A tab flush with an island corner stays inset and follows the island radius. `Input` / `Textarea` frame standalone fields; compound editors use one `EditableShell` `focus-within` border. Selected and pressed stay separate from focus. `tests/unit/focusIndicators.test.ts` fails when a `tabIndex={0}` plus `outline-none` paints nothing.
- **Text selection:** `html` is `user-select: none`. The rule in `globals.css` is unlayered, so it beats a Tailwind utility on the same node. Source data opts in; chrome does not. Opt in with `select-text` on the text node, `[data-select-scope]` for a block (commit body), or `pre` (blame and conflict code). A parent `select-none` does not block a child `select-text` — `FilePathLabel` relies on that, and its `sr-only` full path stays `select-none` so a drag copies the painted string. Copy path still copies the full path. Diff panes and layers stay `none` so a split blank gap cannot take the caret; `[data-diff-row]` is `text`. Selectable plain text: commit subject and body, diff rows, painted file paths, graph summary / author / date, hover-card body and hash, inspector author and relative time, Last commit summary / short oid / time, editor header path. Leave controls alone: hash and parent buttons (click copies or jumps), ref chips, toolbar, status bar, branch chip, list rows, line numbers. Undo, Redo, Cut, Copy, Paste, and Select All are custom Edit menu items, handled once by `useEditCommands` in `selectAllKey.ts`. Do not use the predefined selectors: on macOS they run on the webview and ignore `preventDefault`. A text field keeps the browser command. A terminal uses its own buffer. A selected diff side copies that side. A real field (`input`, `textarea`, `contenteditable`, `.xterm`) always wins; otherwise the last pointer wins over stale focus. `field` and changed-files `list` pass the event through. `scope` selects the `[data-select-scope]`. `diff-old` / `diff-new` mark a logical side — virtual rows are not all in the DOM — and show the copy banner. Reset that side on `diffSelectKey`, not `FileDiff` identity: whole file rebuilds the object every render. Anything else is `suppress`, so the shortcut does not select every opted-in node on the page. Double-click on a commit message does not open reword. A hover-card hash click copies only when the selection is collapsed. The copy banner is `absolute` inside a flex row: give it `self-start` and `w-max`, or the row stretches it and clips the line. `tests/unit/diffSelection.test.ts`.
- **Menu flash** (shortcut acknowledgment, not content locate): when a shortcut runs and a visible toolbar button or menu item owns that command, briefly light that control (~150–200ms) with **`bg-control-active`** (same plate as ghost `:active`) so the user sees the key was recognized. Same idea as the macOS menu-title flash, applied to chrome. Do **not** flip `ToggleButton` `pressed` (that means the mode is on). Do **not** reuse `animate-locate` / Graph–MultiDiff locate / Diff `flashLines` (`N` / `P`) — those mark where content landed, not which control fired. Skip when typing in an input, when focus is in Editor / Terminal, or when the outcome already fills the screen. Under `.reduce-motion`, skip the animation (same gate as `animate-locate` in `globals.css`).
- **Control interaction plates** (tune in [`tokens.css`](../../../packages/design-system/src/tokens.css)): `--control-hover-a` / `--control-active-a` are alphas over `--foreground`. Tailwind: `bg-control-hover` / `bg-control-active`. Ghost buttons use hover → active; menu flash uses active. Keep hover lighter than active. Do not invent one-off washes on toolbar chrome.
- **Component role tokens** (one file per family under `packages/design-system/src/tokens/`, imported by `tokens.css`): each family owns radius, border width, padding, and rest / hover / active / disabled colors. Shared corners that are not a family are `--shape-sm` / `--shape-md` / `--shape-lg` / `--shape-xl` / `--shape-pill` (`rounded-shape-sm`, `rounded-shape`, `rounded-shape-lg`, `rounded-shape-xl`, `rounded-pill`). Opacities are `--opacity-quiet` / `--opacity-dim` / `--opacity-soft` plus `--control-disabled-opacity`. Washes are full colors in `accent.css`, `chrome.css`, and `status.css` — do not write `bg-primary/10`, `rounded-md`, or `opacity-50` at a call site. Checked is its own token where the control can be on. Status ink is `--status-success` / `--status-warning` / `--status-error` / `--status-failed` / `--status-info` (Tailwind `text-success`, `text-warning`, `text-danger`, `text-failed`, `text-info`). Graph lanes are `--graph-0` … `--graph-35`, hue `n * 10`. Neutral grays sit on `:root`; `.light` replaces those colors. Accent-colored roles (primary button, focus ring, selected list, menu highlight, checked tab, switch, checked checkbox, plate, accent washes) read `--accent`, one HSL triplet. `applyAccent` and named accent classes set `--accent` beside `--primary`. Status colors stay written out. Do not point neutrals at `--surface`. Chrome geometry is separate: the default is island radii and shadow. Class `chrome-line` (`tokens/themes/line.css`) zeros radii and the island shadow and turns the seam into a 1px line. It does not change the hue.
- **Surface ladder** (default → raised → overlay): `bg-surface` / `bg-surface-raised` / `bg-surface-overlay`. Structural fills and list-row wash stay on this ladder; transient control feedback uses the control plates above. Soft `bg-surface-raised/NN` is not a step — use a solid ladder color.
- **Compact text actions** (hunk Stage/Unstage, file-row Delete/Resolve): always a hover plate — never ink-only. Use `compactActionClass` (neutral) or `compactDangerActionClass` (destructive). File-row overlays compose `fileRowActionClass` on top of the danger token.
- **Semantic theme roles:** the registry derives `canvas` from `background`, `island` and `glass` from `surface`, and `island-border` from `border-subtle`. Use `semanticOverrides` only for an intentional visual exception; do not repeat aliases in theme palettes.
- **Frosted sticky chrome**: `bg-glass/95 backdrop-blur-sm` (`stickyGlassClass`). `--glass` is theme-aware.
- **Modal dimmer**: `bg-dialog-scrim` + `backdrop-blur-dialog` (`Dialog` overlay). Alpha is `--dialog-scrim-a`; do not use `bg-black/…`.
- **Text ladder** (loud → quiet): `text-foreground` (primary content / selected labels) → `text-muted` (chrome at rest: ghost toolbar, secondary copy) → `text-faint` (tertiary metadata: dates, hashes, column headers). Do not flatten these so Fetch and `12 mins` match — different jobs.
- **Selected / pressed chrome:**
  - **Ghost icon toggles** (Inspector filter/tree, Diff toolbar, Graph Hand): use `ToggleButton` — `pressed` → `text-button-toggle` only, **no** fill. `pressed` means the mode is **on** (filter shown, wrap on), not “click me”.
  - **Tab / chip plates** (`TabStrip` active): `bg-tab-active text-tab-active-fg` (`--tab-active-a`). Icon wells and keyboard focus flash use `bg-plate` (`--plate-a`).
  - Not `variant="secondary"` for selection (that is a raised alternate action).
- **Button roles** (forms / DialogFooter): **primary** (`default`) = confirm; **secondary** = raised body alternate (Browse, Settings tools); **tertiary** (`ghost`) = Cancel / Preview / toolbar; **destructive** (`danger`) = irreversible confirm. Equal-weight DialogBody options use `ChoiceCard` (or `variant="secondary"` + `choiceCardClass`). No `outline` / `link`. A second destructive path in a footer may be tertiary + `text-danger` beside a solid danger confirm.
- **Form field stacks:** use `FormField` (or Settings `Field`); label → control uses `gap-field` (`--field-gap`); Dialog Header/Body/Footer uses `gap-dialog-gap`.
- Borders: `border-border` / `border-border-subtle` (dialogs, lists, menus — not workspace column seams).
- Do **not** invent fills (`bg-muted/15`, random `/NN` alphas, hex). Selection and emphasis go through the component role tokens: `--list-selected-a` (row), `--plate-a` (icon well / focus flash), `--list-press-a` (stronger press). If a step is missing, extend tokens — don’t one-off in the component.
- No hex in components. Exceptions: `FileTypeIcon` / `EditorIcon` (baked brand fills; ADR 0004/0005); accent/theme **swatch data** in settings; xterm theme fallbacks; `Avatar` / `RepoMark` ink on saturated procedural fills (`text-white` + `hsl(…)` / `hsl(var(--graph-N))` — contrast on hue plates, not surface ladder).
- **Icons + destructive copy:** see Accessibility § Named actions (a11y requirement, not decoration).
- **Faces:** paths / OIDs / refs / code → `font-mono` (bake into shared primitives). Repo-relative file paths use `FileLabel` in pane headers (`FileTypeIcon` + `FilePathLabel`: `dirname/` faint + `basename` bright, middle-ellipsis the dir; `sr-only` full path, visual `aria-hidden`). Hover tip = `PathTip` (never native `title` under that tip). Commit prose / author name / relative time → Inter+ss02. See [ADR 0010](../../../docs/adr/0010-identifiers-jetbrains-prose-inter-ss02.md).
- Explicit `<Fragment>` / `import { Fragment } from 'react'` — no `<>`
- Large lists: `@tanstack/react-virtual` (see `VirtualDiff`, commit graph)
- Large text Diffs and Blame paint immediately. Painted lines cap at 5,000 characters and window to the viewport. Do not bring back a Show Diff / Show Blame blank slate. See [ADR 0009](../../../docs/adr/0009-large-diffs-wait-for-show-diff.md).
- `.no-drag` on interactive controls inside the title-bar drag region
- Status bar: left is the current repo (branch, ahead/behind, last fetch, working tree, create PR). Right is the app (AI, zoom, version, settings).

## Tests

- New pure fn → `tests/unit/<name>.test.ts` with `bun:test`
- Structure/a11y → source-string asserts, same as `accessibility.test.ts`
- Critical user journey only → `tests/e2e/smoke.test.ts` (`getByRole` / visible text)
- UI verification: `bun run dev` (demo dataset). Full git: `bun tauri:dev`

## AI provider (rare)

HTTP adapter: `packages/core/src/ai/providers.ts` → register in `createAiProvider` + `AI_PROVIDER_PRESETS`.
CLI agent: `packages/core/src/ai/cliAgents.ts` + allowlist in `apps/desktop/src-tauri/src/ai_cli.rs`.
