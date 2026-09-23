# Changes / History is the only workspace layout

**Supersedes** the dual-mode claim in [0012](./0012-standard-and-preview-layouts.md) and the “second StatusBar layout / default is Standard” lines in [0024](./0024-preview-layout-mode.md). The Changes / History shape from 0024 stays.

Standard (Graph | Inspector | Diff) is removed. The workspace is the 0024 Preview:

| Surface | Shape |
| --- | --- |
| **Changes** | Left sidebar (Changes \| History tabs + Working copy) \| File view. WIP lives here. |
| **History** | Left (tabs + CommitGraph, no WIP row) \| Inspector \| File view. MultiDiff drops Inspector. |

`previewSurface` stays session-only and still starts on **Changes** after reload. There is no `workspaceLayout` preference. StatusBar has one Reset layout control. It pins the file list to 400px and the Inspector to 360px; the File view takes the remaining width. A persisted `workspaceLayout` value is dropped on the next UI save. An old boot stamp with `mode: 'standard'` is read as this layout and paints the Changes two-plate shell.

The Graph does not paint a WIP row. `showsWorkingCopy` keys off the surface only ([0025](./0025-inspector-subject-is-explicit.md)).

## Considered options

- **Keep Standard behind the StatusBar icon** — rejected; the three-column graph is the slow path in daily use, and History already has that island arrangement when you want a commit.
- **Keep the Graph WIP row on History** — rejected; Changes is the working copy.
