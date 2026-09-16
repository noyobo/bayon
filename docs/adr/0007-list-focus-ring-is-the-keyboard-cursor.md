# The list focus ring is the keyboard cursor

**Superseded by** [0013](./0013-keyboard-focus-is-scoped-to-islands.md). This file records the
previous pane-owned model.

Commits and Files (and the working-copy file list) share **one** keyboard cursor. The inset ring is `:focus-visible` on the **pane**, not a border on the selected row. It answers "which list owns ↑/↓?" (WCAG 2.4.7 Focus Visible). Selected rows keep the wash only.

Path: ↑/↓ move inside the focused pane. → leaves Commits for Files. ← returns to Commits and closes the file view. A pointer down focuses that pane without showing the ring; the first key that focuses the pane does.

Reuse the Files overlay: `peer` on the focusable list, sibling `peer-focus-visible:ring-2 peer-focus-visible:ring-inset peer-focus-visible:ring-primary/40`. Do not invent a second ring.

## Considered options

- **Per-row ring** — extra selection chrome. Fights the graph gutter. Does not say which pane owns the keys.
- **Always-on selected-row frame** — mouse and keyboard look the same, so the ring stops meaning "caret".
- **Window-global ↑/↓ for commits while Files is focused** — two cursors, no owner.
