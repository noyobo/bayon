# Virtual paint owns remount and first-row flush

`VirtualInlineDiff` / `VirtualSplitDiff` flatten the Diff, set the remount `key` from `virtualDiffKey`, and apply `isChromeFlushTop` on FlatDiff index 0. DiffViewer passes `diff` + `newLineCount` only.

Wrap mode uses the same `isChromeFlushTop` rule for the first painted chrome row (standalone Expand before the first Hunk, or the first Hunk header).

## Not this ADR

- Diff document load/text (ADR-0016)
- FlatDiff shared with Minimap (ADR-0017)
- rangeExtractor pinning Expand rows (#104)
