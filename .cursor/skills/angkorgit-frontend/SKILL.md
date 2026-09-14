---
name: angkorgit-frontend
description: >-
  AngKorGit React 19.x / IPC / demo UI patterns: dual-path ipc.ts, demo.ts,
  design tokens, accessibility, Zustand stores, View Transitions. Use when
  editing apps/desktop/src, packages/core, packages/design-system, CommandPalette,
  Sidebar, DiffViewer, adopting React 19 APIs, or adding a frontend command/demo stub.
  Local React release notes: docs/react/.
---

# AngKorGit frontend

UI work in **demo mode** (`bun run dev`) unless the bug is Tauri/libgit2-only.

## React 19.x

Pinned: **`react@19.3`**. Before adopting a new 19.x API (View Transitions, Activity, `useEffectEvent`, Actions, …), read the local mirrors in [`docs/react/`](../../../docs/react/README.md) — start with that README’s **AngKorGit usage** table, then the matching release note (`19.3.0.md`, `19.2.0.md`, …). Do not invent patterns from memory when the note is in-tree.

**View Transitions (in use):** Preview sidebar overlay uses `<ViewTransition enter/exit>` + Zustand `startTransition(() => set(…))` + `::view-transition-*` CSS. See `WorkspaceLayout` / `store.ts` / `globals.css`. Urgent `set` = no animation. Skip `framer-motion` in `WorkspaceLayout`. Check WKWebView via `bun tauri:dev` after browser demo.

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

Zustand: read with a selector (`useUi((s) => s.dialog)`). Event handlers use `getState()`. Dialog forms and view-scoped fetch stay in `useState`. Do not subscribe to a whole store (`useUi()`). File name is `store.ts`, not `*Store.ts`. Shared IPC lists (editors, hosting accounts) are Zustand, not ad-hoc listener sets.

Reuse: `ContextMenu` (right-click, always compact), `FileActionsMenu`, `FileMenuLabel`, `CommitMenuLabel`, `PaletteShell` / `paletteListClass` (sticky full-bleed cmdk group headings), `confirm.tsx`, `StickyListHeader` / `stickyGlassClass` (frosted sticky pane/group titles + `stickyListScrollPt`, same plate as Graph WIP), `useListFocus`, `useShortcuts`, `SplitButton` (primary action + menu). Grep before adding a menu item. Button-triggered menus that should match use `DropdownMenuContent compact`.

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
| Mouse hover | Wrap with `Hint` (`disableHoverableContent`; Provider `delayDuration={400}` + `skipDelayDuration={300}`). Hint wraps a span so **disabled** children still tip — put the unlock step in `label` (e.g. `Stage files to commit`) | Put `title={same}` under that `Hint` (double tip); re-enable hoverable content on icon rows |
| Repo paths | `FilePathLabel` (SR) + caller `Hint` (hover; `triggerClassName="min-w-0 flex-1"` when the path is a flex child) + row `aria-label={path}` | Hand-roll basename/dirname in the row |

Prove it with a **unit** test that reads the source (`tests/unit/accessibility.test.ts` pattern), not a new E2E.

List panes (Commits, Files, Changed files) share one keyboard cursor — [ADR 0007](../../../docs/adr/0007-list-focus-ring-is-the-keyboard-cursor.md). Ring the **pane** with the Files overlay (`peer` + `peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-primary/40`). Do not put a ring on the selected row. ↑/↓ stay in the focused pane; → Commits → Files; ← back. Pointer down focuses the pane without the ring. The File view follows that cursor after idle — [ADR 0008](../../../docs/adr/0008-file-view-follows-the-list-cursor.md). Selecting a commit auto-opens its first file only in Preview (Standard would cover the graph). Do not open Diff on every arrow. Large text Diffs and Blame wait for Show Diff / Show Blame — [ADR 0009](../../../docs/adr/0009-large-diffs-wait-for-show-diff.md).

## Visual

- Colors via tokens only (`bg-surface`, `bg-surface-raised`, `text-foreground`, `text-muted`, `border-border`). Tokens: `packages/design-system/src/tokens.css`
- No hex in components. Exceptions: `FileTypeIcon` (Material, baked fills) and `EditorIcon` (Simple Icons subset plus an in-repo three-tone VS Code ribbon; dark theme plates near-black marks). See ADR 0004 and 0005.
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
