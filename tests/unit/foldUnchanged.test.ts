import { describe, expect, it } from 'bun:test';
import { foldUnchangedDiff } from '@bayon/core/diff/foldUnchanged';
import {
  demoCommitDiff,
  demoFileText,
  demoSideLaneMultiDiffOid,
} from '../../apps/desktop/src/core/demo';
import { originalHunkIndexes } from '../../apps/desktop/src/features/diff/model/flatDiff';
import {
  expandWholeTextDiff,
  expansionRows,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/model/textDiffExpansion';

describe('fold context inside a hunk', () => {
  it('folds the head, middle and tail while preserving selection coordinates', () => {
    const original = demoCommitDiff(demoSideLaneMultiDiffOid()).find(
      (diff) => diff.path === 'src/shared/reviewRows.ts',
    )!;
    expect(original.hunks).toHaveLength(1);
    const folded = foldUnchangedDiff(original);
    expect(folded.hunks).toHaveLength(2);
    expect(folded.hunks.map((hunk) => hunk.lines.length)).toEqual([8, 8]);
    const lines = splitFileLines(demoFileText(original.path)!);
    expect(expansionRows(folded, lines.length).map((gap) => gap.hidden)).toEqual([77, 34, 7]);
    const changed = (diff: typeof original) =>
      diff.hunks.flatMap((hunk) => hunk.lines.filter((line) => line.kind !== 'context'));
    const before = changed(original);
    changed(folded).forEach((line, index) => {
      expect(line).toBe(before[index]);
      expect(originalHunkIndexes(original).get(line)).toBe(0);
    });
    const whole = expandWholeTextDiff(folded, lines);
    expect(whole.hunks).toHaveLength(1);
    expect(whole.hunks[0].lines).toEqual(original.hunks[0].lines);
    expect(foldUnchangedDiff(folded)).toBe(folded);
  });
});
