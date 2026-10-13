# Diff code organization

[中文](./diff-organization-zh.md)

Purpose: document ownership of patch data, expansion, coordinates, rendering and interaction. Connector rendering is outside this refactor.

Paths are relative to `apps/desktop/src/features/diff/`.

| Location | Responsibility |
| --- | --- |
| Root | Panel/file orchestration, shared viewer and toolbar controls |
| `model/` | Pure row projection, expansion and changed-region semantics |
| `document/` | Loading, matching text to patches, expansion state and paint assembly |
| `layout/` | Row metrics, coordinates, text measurement, viewport adaptation and change-bar geometry |
| `render/` | React code lines, gutters, chrome and virtual-view painting |
| `interaction/` | Selection/copy, search, reading position and file navigation state |
| `layout/legacy/` | Previous connector geometry, retained for reference and existing tests |

The pure model imports pairing directly from core and does not load React or render modules. Expansion transforms remain in `model/textDiffExpansion`; `document/useExpandedDiff` owns React state. Pure `layout/rowMetrics` no longer depends on gutter controls or theme paint.

`buildRowLayout(rows, heightOf)` provides one ordered coordinate table and total height. Inline/split painters build it using their wrapping width; virtualizer estimates, eager split rows, change bars and change-navigation offsets consume the result. Viewport adaptation still owns visible-row selection, stacked-file offsets and scrolling. Original changed-line objects remain the selection identity through projection and expansion.

`diffViewChrome` owns change-bar visibility and selection availability for the reading purpose and whitespace comparison mode. Whitespace-filtered working views hide both controls; exact comparison restores them. Whole-file commit choices remain in the selection store, independent of layout.

Callers and tests import the responsible module directly. No root compatibility forwarding files or startup rendering dependencies were added. The legacy connector module is not used by active painters or change-bar layout.

Manual regression: run `bun run dev`, open Changes → `CommitGraph.tsx` and compare inline/split, wrapping, expanded context and hunk checks. In `whitespace-fixture.ts`, Ignore whitespace must hide the bar and checks; turning filtering off restores them. In History → `feature/lanes`, check `reviewRows.ts` folding and scrolling into the next file. Positions and selections should remain stable.

Virtual painters keep their mounted instance when file data or hunk shapes change. Row keys own reconciliation; row layout and virtualizer measurement update in place. Reading position, horizontal pan and text selection keep their existing data-update hooks. Switch Changes → `src/demo/switch-long.ts` / `src/demo/switch-short.ts` repeatedly in inline/split, with wrapping and Whole file enabled; code panes should stay mounted, show the current file and restore its reading position.
