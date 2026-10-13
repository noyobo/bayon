# Diff document owns load, text, and Expand

Update (2026-10-13): the content-based remount decision below is superseded. Virtual painters now update rows and measurements in place; see [Diff code organization](../notes/diff-organization.md).

更新（2026-10-13）：下文按内容重建渲染器的决定已被替代。虚拟渲染器现在原地更新行和测量，见[Diff 代码组织](../notes/diff-organization-zh.md)。

A Diff (and File history) paints through a **Diff document** session: one hook loads the `FileDiff` and the file text, keeps the previous Diff on screen until the next arrives, and only enables Expand when the text key matches the painted Diff.

`virtualDiffKey` remounts on mode or Hunk contents, not when Expand text arrives late. Late text measures in place.

## Not this ADR

- MultiDiff brings its own FileDiff. The Diff document only supplies Expand text, and that read waits until the first Expand, or until Whole file is on and the section is open.
- FlatDiff row-model sharing (minimap / search / virtualizer) is separate.
- Working copy mixed still loads both sides into this session. Paint is one scroll; staged is a check, not a second view ([0027](./0027-staged-is-a-check-not-a-group.md)).

## Why

Clearing `fileText` and encoding `newLineCount` in the virtual list key remounted Expand chrome on every file switch (Expand Up flash) even when Hunk structure did not change.
