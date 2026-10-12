# File view follows the list cursor after idle

↑/↓ in Files (and Changed files) moves the list cursor immediately. The File view — Diff, Blame, or File history — follows after a short idle (80ms), not on every step. Click and Enter / → open now. Selecting a commit auto-opens its first file in the right dock (the dock does not cover the graph).

↑/↓ in Graph is the same split: the commit highlight (`selectedOid`) moves immediately; Inspector and Preview’s first file follow `inspectorSubject` after idle ([0025](./0025-inspector-subject-is-explicit.md)). Click a commit, or → into Files, flushes Inspector now.

The step onto the first or last row opens now, in Files and in Graph. Further repeats do not move the cursor, so waiting out the idle would leave the picture on the previous row. “Now” skips the idle delay, but downstream work waits for a frame and its following task so cursor feedback can paint first. Inspector/file-list work precedes the next Diff; a new selection cancels pending follows. See the bilingual [Development guide](../Development.md#commit-choices-and-gits-index).

A large JS Diff runs highlight.js on the main thread. If that work shares a turn with the key that moved the cursor, later keys starve. A Worker would only move tokenize; React commit and the virtual list still block, and walking would start and cancel a Worker per file.

While the cursor is moving, the File view may still show the previous file. Comment-block highlight warms on idle after first paint, not before it.

## Considered options

- **Eager File view** — cursor and Diff are one fact. Requires making every Diff cheap (Worker, skip highlight). Keys still wait on the first paint of a large file.
- **Enter-only File view** — walking never updates Diff. Fights “click a commit, see its first file”.
- **highlight.js Worker** — helps a settled large file. Does not keep ↑/↓ alive if Diff still opens on every step.
