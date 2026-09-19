# Desktop layout mode (Changes / History)

Adds a third StatusBar workspace layout beside [0012](./0012-standard-and-preview-layouts.md). Matches GitHub Desktop’s sidebar tabs (`repository.tsx` `RepositorySectionTab`), adapted to AngKorGit islands.

| Tab | Shape |
| --- | --- |
| **Changes** | Two columns: left sidebar (**Changes \| History** tabs + Working copy) \| File view. WIP lives here — not on the Graph. |
| **History** | Three columns: left (**tabs** + CommitGraph, no WIP row) \| Inspector \| File view — same islands as Standard. |

Default on first launch remains **Standard**. Preferring Desktop persists as `workspaceLayout: 'desktop'`. The Changes / History tab (`desktopSurface`) is **session-only** and always starts on **Changes** when entering the layout or after reload — History is opt-in.

⌘1–9 stay Repository tabs. Changes / History are surfaces **only** inside Desktop layout (see `apps/desktop/CONTEXT.md`).

Panel sizes use a shared left|right shell (`angkorgit-desktop-cols-v1`) so Changes ↔ History keeps the same left width; History nests Inspector | Diff in the right (`angkorgit-desktop-history-right-v1`). History’s Graph stays mounted via React `<Activity>` while on Changes so scroll / walk state survive the tab switch.

Boot stamp (`mode: 'desktop'`) first-paints the Changes two-plate shell (ADR-0023), not Graph.

## Considered options

- **History as commit list \| (files+diff) only (strict Desktop)** — rejected; reuse CommitGraph + existing three-column Inspector \| Diff.
- **WIP row still on Graph in Desktop** — rejected; Changes tab is the WIP surface.
- **Persist History tab across restarts** — rejected for v1; first paint always Changes.
- **Make Desktop the default layout** — out of scope.
