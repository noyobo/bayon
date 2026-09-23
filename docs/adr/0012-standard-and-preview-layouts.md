# Standard and Preview workspace layouts

**Superseded by [0026](./0026-changes-history-is-the-only-layout.md).** Changes / History is the only workspace. The note below is the decision it replaced.

**Supersedes** the “Preview is the only layout” claim in [0011](./0011-preview-is-the-only-layout.md). Refs still live in PaletteShell panels (0011’s other half stays).

The workspace has two modes, switched from the StatusBar (not Settings):

| Mode | Shape | Defaults |
| --- | --- | --- |
| **Standard** (`Columns3`) | Graph \| Inspector \| Diff | `28% / 24% / 48%` |
| **Preview** (`PanelLeft`) | Changes / History tabs — [0024](./0024-preview-layout-mode.md) | Horizontal `32% / 68%` (left min **320px**) |

The Preview described in this ADR’s first draft (Inspector stacked over Graph, Diff on the right) was **removed**: the Changes tab covers the same intent with one fewer layout. Only its shape is gone; everything below still holds.

Default on first launch is **Standard**. Preference persists in `angkorgit-ui` as `workspaceLayout`.

Inspector behavior is unchanged: WIP → Working copy; selected commit → Commit details. That mapping was an inference from an empty selection, which stopped holding once [0024](./0024-preview-layout-mode.md) moved WIP off the Graph; [0025](./0025-inspector-subject-is-explicit.md) makes the subject explicit instead.

Keyboard follows the semantic focus ownership model in [0015](./0015-semantic-workspace-focus.md).
Standard and Preview change island geometry, so directional handoff follows the visible arrangement;
list interaction and delayed follow behavior remain unchanged.

Panel sizes use separate `localStorage` ids (`angkorgit-standard-cols-v1`, `angkorgit-preview-cols-v2`, `angkorgit-preview-history-right-v1`) so the two modes do not fight.

## Considered options

- **Settings Appearance toggle** — infrequent preference UI; StatusBar icons match the old ADR 0001 status-bar door without restoring a Settings control.
- **Always-on Working copy while browsing commits** — would need a third slot for Commit details; keep the Inspector swap.
- **Hard-code one Graph↔Files handoff for both layouts** — rejected; island navigation follows the
  visible geometry while list arrows remain available in interaction mode.
