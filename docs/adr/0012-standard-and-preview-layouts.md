# Standard and Preview workspace layouts

**Supersedes** the “Preview is the only layout” claim in [0011](./0011-preview-is-the-only-layout.md). Refs still live in PaletteShell panels (0011’s other half stays).

The workspace has three modes, switched from the StatusBar (not Settings). Standard and Preview (this ADR):

| Mode | Shape | Defaults |
| --- | --- | --- |
| **Standard** (`Columns3`) | Graph \| Inspector \| Diff | `28% / 24% / 48%` |
| **Preview** (`PanelsRightBottom`) | Left: Inspector over Graph; right: Diff | Horizontal `20% / 80%` (left min **400px**); vertical `70% / 30%` |

**Desktop** (Changes / History tabs) is [0024](./0024-desktop-layout-mode.md).

Default on first launch is **Standard**. Preference persists in `angkorgit-ui` as `workspaceLayout`.

Inspector behavior is unchanged: WIP → Working copy; selected commit → Commit details. In Preview, the Graph stays visible under the Inspector so Working copy remains the primary surface when the WIP row is selected.

Keyboard follows the semantic focus ownership model in [0015](./0015-semantic-workspace-focus.md).
Standard and Preview change island geometry, so directional handoff follows the visible arrangement;
list interaction and delayed follow behavior remain unchanged.

Panel sizes use separate `localStorage` ids (`angkorgit-standard-cols-v1`, `angkorgit-preview-cols-v1`, `angkorgit-preview-left-v1`) so the two modes do not fight.

## Considered options

- **Settings Appearance toggle** — infrequent preference UI; StatusBar icons match the old ADR 0001 status-bar door without restoring a Settings control.
- **Always-on Working copy while browsing commits** — would need a third slot for Commit details; keep the Inspector swap.
- **Hard-code one Graph↔Files handoff for both layouts** — rejected; island navigation follows the
  visible geometry while list arrows remain available in interaction mode.
