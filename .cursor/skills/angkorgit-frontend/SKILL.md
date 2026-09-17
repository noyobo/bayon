---
name: angkorgit-frontend
description: >-
  AngKorGit React 19.x / IPC / demo UI patterns: dual-path ipc.ts, demo.ts,
  design tokens, accessibility, Zustand stores, View Transitions. Use when
  editing apps/desktop/src, packages/core, packages/design-system, CommandPalette,
  DiffViewer, adopting React 19 APIs, or adding a frontend command/demo stub.
  Local React release notes: docs/react/.
---

# AngKorGit frontend

UI work in **demo mode** (`bun run dev`) unless the bug is Tauri/libgit2-only.

## React 19.x

Pinned: **`react@19.3`**. Before adopting a new 19.x API (View Transitions, Activity, `useEffectEvent`, Actions, …), read the local mirrors in [`docs/react/`](../../../docs/react/README.md) — start with that README’s **AngKorGit usage** table, then the matching release note (`19.3.0.md`, `19.2.0.md`, …). Do not invent patterns from memory when the note is in-tree.

**React Compiler (in use):** Enabled via `jsc.transform.reactCompiler: true` in `apps/desktop/rspack.config.js` (`builtin:swc-loader`). Do **not** add `useCallback` / `useMemo` / `React.memo` by default — the compiler memoizes. Keep a hook only when you need a stable identity the compiler cannot infer (rare; e.g. some external lib APIs), or for expensive pure work that is clearly not a React component/hook boundary. Prefer plain functions and inline handlers.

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
- Repo-shaped UI needs a fixture in `demo.ts`. Remotes: `origin` (https) + `upstream` (ssh). Issue links / chips: HEAD summary `(#68)` and a body with `Fixes #12`. Large diffs: the Yarn delete commit. Recents: `angkorgit` 2↑0↓, `temple-ui` 4↑0↓, `api-gateway` 0↑4↓.
- Command name = Rust fn name (`file_blame`)
- Args camelCase, match `#[tauri::command]` params (`path`, `file`, `rev`)
- Pausable git ops return `OpOutcome` (`ok` | `conflicts` | `up_to_date` | `fast_forward`), not thrown errors. Surface with existing `toastOutcome()` from `@/shared/toastOutcome`

Shared domain types live in `@angkorgit/core` (`packages/core/src/git/types.ts`). Keep them in sync with Rust `serde(rename_all = "camelCase")` structs.

## Where UI goes

| Kind | Path |
| --- | --- |
| Feature UI + local store | `apps/desktop/src/features/<domain>/` |
| Shared chrome | `apps/desktop/src/components/` |
| Global UI/workspace | `apps/desktop/src/features/ui/store.ts` (Zustand + persist) |
| Repo state | `apps/desktop/src/features/repository/store.ts` |
| Domain cache | `apps/desktop/src/features/<domain>/store.ts` (session, no persist) |
| Pure logic | `packages/core/src/` — unit-test here, not in JSX |

Zustand: read with a selector (`useUi((s) => s.dialog)`). Event handlers use `getState()`. Dialog forms and view-scoped fetch stay in `useState`. Do not subscribe to a whole store (`useUi()`). File name is `store.ts`, not `*Store.ts`. Shared IPC lists (editors, hosting accounts) are Zustand, not ad-hoc listener sets. Native menus that need a branch pick call `useUi.getState().openPalette('merge' | 'rebase' | 'squashMerge' | 'compare')` — CommandPalette reads `paletteIntent`. Do not toast a stub. Workspace layout mode is `workspaceLayout: 'standard' | 'preview'` (StatusBar icons; ADR 0012) — not Settings.

Reuse: `ContextMenu` (right-click, always compact), `FileActionsMenu`, `FileMenuLabel`, `CommitMenuLabel`, `PaletteShell` / `paletteRowClass` (Alfred search field + icon wells; selected row is `bg-primary/10`), `confirm.tsx`, `StickyListHeader` / `stickyGlassClass` (frosted sticky pane/group titles + `stickyListScrollPt`, same plate as Graph WIP), `PaneHeader` / `paneHeaderClass` (column top chrome: `h-10` + `px-3` + `bg-transparent`, no hard `border-b` — Graph / Inspector / Diff; do not override height or horizontal padding), `IslandPanel` / `islandPanelClass` (`rounded-island bg-island shadow-island` tool windows on `bg-canvas`), `EditableShell` (one editable-focus frame around a compound editor), `useListFocus`, `useShortcuts`, `SplitButton` (primary action + menu), `SearchInput` (h-7, `border-border` + `bg-surface` + `shadow-sm`, outer focus halo, clear — file lists / welcome / dialogs), `InputClearButton` (clear alone when the field is custom — Graph find, cmdk palettes). Grep before adding a menu item. Button-triggered menus that should match use `DropdownMenuContent compact`.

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
| Mouse hover | Wrap with `Hint` (`disableHoverableContent`; Provider `delayDuration={400}` + `skipDelayDuration={300}`). Hint wraps a span so **disabled** children still tip — put the unlock step in `label` (e.g. `Stage files to commit`). App-wide mute while dragging: `useUi.setHintsSuspended(true)` → `TooltipProvider suspendHints` (do not drill `disabled` per tip). | Put `title={same}` under that `Hint` (double tip); re-enable hoverable content on icon rows; import `useUi` inside design-system `Hint` |
| Repo paths | `FilePathLabel` (SR) + caller `Hint` (hover; `triggerClassName="min-w-0 flex-1"` when the path is a flex child) + row `aria-label={path}` | Hand-roll basename/dirname in the row |

Prove it with a **unit** test that reads the source (`tests/unit/accessibility.test.ts` pattern), not a new E2E.

Repository keyboard focus is island-scoped — [ADR 0013](../../../docs/adr/0013-keyboard-focus-is-scoped-to-islands.md). Canonical scopes are Toolbar / Graph / Inspector / File-view / Terminal island; Working copy and Commit details are Inspector Surfaces, not Island names (see `apps/desktop/CONTEXT.md`). Islands do not draw an active frame. The active Island item identifies the current scope: simple items get a primary-tint background, while editable components keep their normal surface and get one highlighted primary border plus a soft 4px outer halo at 15% opacity on the component boundary. Selected/pressed state is separate primary text. Arrows choose the nearest item by screen direction, then a geometric neighbor Island. Missing neighbors fall sideways (`↓→`, `→↓`, `↑←`, `←↑`), then wrap from the opposite screen edge. During one held direction key, exclude visited Islands until all visible Islands complete one circuit. Directional entry starts at the near edge—never restore a stale item. A Composite owns only its internal axis: vertical lists own up/down, TabStrip owns left/right, and Editor/Terminal own both in interaction. Consume a direction only when the internal cursor moves; at a boundary or on an unowned axis call `requestIslandNavigation`. Focus handoff never closes a Surface. Inputs, search, editable text, and Composites use Enter to enter interaction and Escape to return. Dialogs, menus, listboxes, palettes, and StatusBar keep conventional focus behavior. DOM focus is the source of truth—do not add `activeIsland` to Zustand. Graph / Files delayed follow remains [ADR 0008](../../../docs/adr/0008-file-view-follows-the-list-cursor.md): cursor now, Inspector/FileView after idle. Large text Diffs and Blame wait for Show Diff / Show Blame — [ADR 0009](../../../docs/adr/0009-large-diffs-wait-for-show-diff.md).

## Visual

- Colors via tokens only. Theme palette/metadata/pairs live in `themeRegistry.ts`; run `bun run themes:generate` after edits. `themes.css` is generated, `tokens.css` keeps theme-independent primitives, and the Tailwind preset exposes both.
- **Island workspace chrome** (WebStorm-style tool windows): shell and columns sit on `bg-canvas`; wrap Graph / Inspector / Diff / Terminal in `IslandPanel` (`islandPanelClass` → `rounded-island bg-island shadow-island`). The Toolbar is also an island (`mx-island rounded-island bg-island shadow-island`); the draggable title bar and status bar stay flush on the canvas. Separate islands with `p-island` / `gap` (`--island-gap`), not `border-*-subtle` rules. Resize gutters are transparent hit strips (`ResizeSeparator` + `w-1.5` / `h-1.5`). Shell rails have no hard top/bottom borders. Internal list / diff / hunk rules may still use `border-border-subtle` for scanability.
- **Island focus chrome:** `data-island-active` is routing state only and draws no frame. `data-island-active-item` uses a 15% primary overlay for simple items and clears their border/ring. Editable items keep their normal surface, set the border to `hsl(var(--primary) / 0.8)`, and add `0 0 0 4px hsl(var(--primary) / 0.15)`. Follow the component boundary: `Input`/`Textarea` frame standalone fields; compound editors such as Graph Find and Commit message use `EditableShell` once and never annotate nested fields in feature code. Do not restore pane overlays or component `focus-visible:ring-*` inside an island. Overlay and StatusBar controls keep the design-system focus ring.
- **Surface ladder** (default → raised → overlay): `bg-surface` / `bg-surface-raised` / `bg-surface-overlay`. Toolbar / ghost hover = `hover:bg-surface-raised`. Raised control hover = `hover:bg-surface-overlay`. Soft `bg-surface-raised/NN` is not a step — use a solid ladder color.
- **Semantic theme roles:** the registry derives `canvas` from `background`, `island` and `glass` from `surface`, and `island-border` from `border-subtle`. Use `semanticOverrides` only for an intentional visual exception; do not repeat aliases in theme palettes.
- **Frosted sticky chrome**: `bg-glass/95 backdrop-blur-sm` (`stickyGlassClass`). `--glass` is theme-aware.
- **Modal dimmer**: `bg-scrim/60` (`Dialog` overlay). `--scrim` is near-black; do not use `bg-black/…`.
- **Text ladder** (loud → quiet): `text-foreground` (primary content / selected labels) → `text-muted` (chrome at rest: ghost toolbar, secondary copy) → `text-faint` (tertiary metadata: dates, hashes, column headers). Do not flatten these so Fetch and `12 mins` match — different jobs.
- **Selected / pressed chrome:**
  - **Ghost icon toggles** (Inspector filter/tree, Diff toolbar, Graph Hand): use `ToggleButton` — `pressed` → `text-primary` only, **no** fill (`bg-primary/15` / `bg-surface-raised`). `pressed` means the mode is **on** (filter shown, wrap on), not “click me”.
  - **Tab / chip plates** (`TabStrip` active): still `bg-primary/15 text-primary`.
  - Not `variant="secondary"` for selection (that is a raised alternate action).
- Borders: `border-border` / `border-border-subtle` (dialogs, lists, menus — not workspace column seams).
- Do **not** invent fills (`bg-muted/15`, random `/NN` alphas, hex). Blessed primary tints for selection/emphasis: `/15` plate, `/10` row highlight, `/20` pressed hover. If a step is missing, extend tokens — don’t one-off in the component.
- No hex in components. Exceptions: `FileTypeIcon` / `EditorIcon` (baked brand fills; ADR 0004/0005); accent/theme **swatch data** in settings; xterm theme fallbacks; `Avatar` / `RepoMark` ink on saturated procedural fills (`text-white` + `hsl(…)` / `hsl(var(--graph-N))` — contrast on hue plates, not surface ladder).
- **Icons + destructive copy:** see Accessibility § Named actions (a11y requirement, not decoration).
- **Faces:** paths / OIDs / refs / code → `font-mono` (bake into shared primitives). Repo-relative file paths use `FilePathLabel` (`dirname/` faint + `basename` bright, middle-ellipsis the dir; `sr-only` full path, visual `aria-hidden`). Hover tip = caller `Hint`, never native `title` under that Hint. Commit prose / author name / relative time → Inter+ss02. See [ADR 0010](../../../docs/adr/0010-identifiers-jetbrains-prose-inter-ss02.md).
- Explicit `<Fragment>` / `import { Fragment } from 'react'` — no `<>`
- Large lists: `@tanstack/react-virtual` (see `VirtualDiff`, commit graph)
- Large text Diffs and Blame (~4.4MB or a line longer than 5,000 characters) wait for Show Diff / Show Blame. Painted lines cap at 5,000 characters and window to the viewport (WKWebView). File history uses DiffViewer, so it already waits. See [ADR 0009](../../../docs/adr/0009-large-diffs-wait-for-show-diff.md).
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
