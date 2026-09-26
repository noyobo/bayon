# Staged is a check, not a group

Working copy and its diff do not group by staged.

**Changes.** One path is one row. Staged is that row's checkbox: included, not included, or partial. There is no Staged section and no second row for the staged side of the same path. Group by change (modified, new, deleted, renamed) is a different grouping and stays.

**Diff.** One scroll of that path's hunks. Staged is the check on each hunk. There is no staged / unstaged switch, no side badge, and no `onlySide` paint. The file check on the diff is the same include state as the list row.

**After paint, the view stays.** Rendering the diff is the last time that view moves. Checking or unchecking a file or a hunk only confirms include state. It does not open another side, replace the scroll with another document, move the hunk into a staged group, or jump the file to another row. A later refresh may update the check. It does not restage the layout.

[0016](./0016-diff-document-owns-load-and-expand.md) still loads both working-copy sides into the document. That load is not a second view. Paint combines them into the one scroll. Expand stays on the side that owns the hunk.

## Considered options

- **Two rows per path**, so the dock can select a side — rejected. The checkbox is the side.
- **Header badges that switch staged and modified** (`onlySide`) — rejected. Both hunks are already in the scroll; the check marks which are included.
- **Move a hunk into a staged group when it is checked** — rejected. The hunk stays where it was painted.
