# FlatDiff is the Diff row model

Virtual Diff, Diff Minimap / N/P jump, and find-in-diff scroll share one **FlatDiff**: headers, Expand gaps, line or pair rows, and EOF. Change-block fractions are pixel offsets over FlatDiff height so Expand and EOF shift targets the same way the virtual list grows.

`buildFlatDiff(diff, view, newLineCount)` is the seam. Wrap mode still walks Hunks directly.

## Not this ADR

- Diff document load/text session (ADR-0016)
- MultiDiff Expand
- Hiding remount / flushTop inside Virtual paint
