# Semantic workspace focus

## Decision

Bayon uses native sequential focus between workspace controls and bounded focus ownership
inside composites. It does not infer cross-panel destinations from screen geometry.

- Tab and Shift+Tab follow DOM order. Tab is not the way to the next column.
- Up and down stay inside the list that owns them.
- Left and right move to the named neighbor column when this list has no local use for that key. The neighbors are [Column arrows](../notes/column-arrows.md), not screen geometry.
- Go to Panel provides explicit Graph, Inspector, File view, and Terminal destinations.
- DOM focus is the source of truth. Zustand stores business state, never focus state.

## Ownership

`@fluentui/react-tabster` owns plain custom composites such as Toolbar, Status bar, and TabStrip.
The design system wraps its hooks so feature code does not depend directly on Tabster.

Virtualized or selection-driven lists keep logical cursor movement in their feature because
unmounted rows do not exist in the DOM. Graph, Working Copy files, and Commit Details files own
their vertical arrows. Horizontal neighbors are [Column arrows](../notes/column-arrows.md).

Radix owns dialogs, menus, selects, and its other overlay primitives. cmdk owns palettes. Editor,
Terminal, contenteditable, and other full keyboard owners are Tabster-uncontrolled regions.

Each surface has exactly one focus owner.

## Focus presentation

Native controls retain their design-system `focus-visible` treatment. How that frame, the list
wash, titles, and text selection are painted is [Focus and selection](../notes/focus-interaction.md).
EditableShell draws one `focus-within` border and halo around a compound editor. Keyboard-focused
list containers draw an inset ring. Persistent selected and pressed state remains independent from
keyboard focus.

IslandPanel remains visual tool-window chrome and an accessible labelled focus region. It is not a
navigation engine.

## Rejected alternatives

- **Tune the geometry algorithm:** layout, visibility, scrolling, and fallback still change the
  destination without changing user intent.
- **Norigin Spatial Navigation:** mature for TV remotes, but retains geometry ambiguity in a
  desktop workspace.
- **A complete IDE tool-window model:** F6/F12 history and a global focus coordinator are
  disproportionate for this application.
- **Tabster everywhere:** it would overlap with Radix, cmdk, virtual cursors, Editor, and Terminal.

## Consequences

Workspace focus no longer wraps or falls sideways. Users leave a composite with Tab or choose a
destination through Go to Panel. Plain composites gain consistent arrow behavior and focus memory
from Tabster, while specialized surfaces preserve their native or logical keyboard semantics.
