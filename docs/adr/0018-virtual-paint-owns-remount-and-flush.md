# Virtual paint owns remount and first-row flush

Update (2026-10-13): the content-based remount decision below is superseded. Virtual painters now update rows and measurements in place; see [Diff code organization](../notes/diff-organization.md).

更新（2026-10-13）：下文按内容重建渲染器的决定已被替代。虚拟渲染器现在原地更新行和测量，见[Diff 代码组织](../notes/diff-organization-zh.md)。

`VirtualInlineDiff` / `VirtualSplitDiff` flatten the Diff, set the remount `key` from `virtualDiffKey`, and apply `isChromeFlushTop` on FlatDiff index 0. DiffViewer passes `diff` + `newLineCount` only.

Wrap mode uses the same `isChromeFlushTop` rule for the first painted chrome row (standalone Expand before the first Hunk, or the first Hunk header).

## Not this ADR

- Diff document load/text (ADR-0016)
- FlatDiff shared with Minimap (ADR-0017)
- rangeExtractor pinning Expand rows (#104)
