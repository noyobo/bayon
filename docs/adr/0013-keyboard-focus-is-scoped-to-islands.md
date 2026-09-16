# Keyboard focus is scoped to islands

**Supersedes** the pane-ring model in [0007](./0007-list-focus-ring-is-the-keyboard-cursor.md).

Repository chrome uses two visible keyboard cursors:

1. The active island has the only primary focus frame.
2. The active control inside it has a primary-tint background. Persistent selected or pressed
   state remains primary text and is independent of keyboard focus.

In navigation mode, ↑/↓/←/→ choose the nearest visible control in that screen direction. At an
island edge, the same key moves to the nearest island in that direction. Candidates whose
cross-axis range overlaps the current island win over diagonal candidates; this makes Inspector
right resolve to File view instead of the Toolbar in both Standard and Preview without hard-coded
layout maps. If geometry has no
neighbor, down falls back to right, right to down, up to left, and left to up. If neither direction
has an island, navigation wraps from the opposite screen edge. Directional entry starts from the
new island's near edge instead of restoring an old active item, so a held key visits its controls
instead of forming a two-island loop. While one direction key remains held, already visited islands
are excluded until every visible island has been visited; only then does the next circuit begin.

Inputs, search, editable text, list composites, and Terminal use an interaction mode. Enter enters
it, their native arrow behavior then owns the keys, and Escape returns to island navigation.
Pointer or explicit programmatic focus enters interaction directly. Buttons keep Enter/Space
activation without a separate mode.

DOM focus remains the accessibility source of truth. The coordinator derives island activity from
focus containment; it is not duplicated in the UI store. Dialogs, menus, listboxes, palettes, and
other focus traps suspend island routing and retain standard focus-visible behavior. StatusBar is a
flush rail outside the island model and remains Tab-accessible.

Graph, Commit Files, Changed Files, TabStrip, Editor, and Terminal are Composites: Island items
with an internal cursor and an owned axis. Vertical lists own up/down; TabStrip owns left/right;
Editor and Terminal own both while in interaction. A Composite consumes a direction only when its
cursor moves. At its first/last item, or on an axis it does not own, it hands the direction back to
the Island coordinator. Focus handoff does not close or otherwise mutate the Surface.

Graph's bare arrow handlers are local to its table rather than window-global, so another island
cannot accidentally move Graph. Inspector Files flushes its current file before handing right to
the File-view island; handing left does not close that File view.

Delayed follow behavior from [0008](./0008-file-view-follows-the-list-cursor.md) is unchanged:
moving a Graph or Files cursor updates the highlight now and follows Inspector/FileView after idle.

## Considered options

- **A focus ring on every control** — obscures island ownership and duplicates the active-island
  frame.
- **Zustand `activeIsland` state** — creates a second focus authority that can drift from DOM focus.
- **Always-native input arrows** — makes spatial navigation stop as soon as an input becomes active;
  explicit Enter/Escape interaction keeps both behaviors available.
- **Clamp a Composite at its first/last item** — makes a held Arrow key stall. Boundary handoff
  preserves continuous directional movement.
- **Name Islands after current content** — makes the same scope alternate between “Working copy
  island” and “Commit details island”. Stable container names preserve one vocabulary.
- **Include StatusBar** — rejected; it remains a compact edge rail navigated by Tab.
