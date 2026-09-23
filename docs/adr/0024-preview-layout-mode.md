# Preview layout mode (Changes / History)

**Superseded in part by [0026](./0026-changes-history-is-the-only-layout.md).** This shape is the only workspace; it is no longer a second StatusBar mode, and cold start is Changes. The note below is how that shape was chosen.

**Replaces** the Inspector-over-Graph Preview in [0012](./0012-standard-and-preview-layouts.md). Preview is now the second StatusBar layout: GitHub Desktop’s sidebar tabs (`repository.tsx` `RepositorySectionTab`), adapted to Bayon islands.

| Tab | Shape |
| --- | --- |
| **Changes** | Two columns: left sidebar (**Changes \| History** tabs + Working copy) \| File view. WIP lives here — not on the Graph. |
| **History** | Three columns: left (**tabs** + CommitGraph, no WIP row) \| Inspector \| File view — same islands as Standard. A side-lane MultiDiff drops Inspector (Graph \| File dock, like Changes). |

Default on first launch remains **Standard**. Preferring Preview persists as `workspaceLayout: 'preview'`. The Changes / History tab (`previewSurface`) is **session-only** and always starts on **Changes** when entering the layout or after reload — History is opt-in.

⌘1–9 stay Repository tabs. Changes / History are surfaces **only** inside Preview layout (see `apps/desktop/CONTEXT.md`).

Panel sizes use a shared left|right shell (`angkorgit-preview-cols-v2`) so Changes ↔ History keeps the same left width; History nests Inspector | Diff in the right (`angkorgit-preview-history-right-v1`) unless MultiDiff is open, in which case the right column is the File dock alone. History’s Graph stays mounted via React `<Activity>` while on Changes so scroll / walk state survive the tab switch.

Boot stamp (`mode: 'preview'`) first-paints the Changes two-plate shell (ADR-0023), not Graph.

## Considered options

- **Keeping the old Preview as a third mode** — rejected; Changes covers the same “Working copy beside the diff” intent with one fewer layout.
- **History as commit list \| (files+diff) only (strict GitHub Desktop)** — rejected; reuse CommitGraph + existing three-column Inspector \| Diff.
- **WIP row still on Graph in Preview** — rejected; Changes tab is the WIP surface.
- **Persist History tab across restarts** — rejected for v1; first paint always Changes.
- **Make Preview the default layout** — out of scope.
