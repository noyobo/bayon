import { describe, expect, it } from 'bun:test';
import { demoFileText, demoLargeFileDiff } from '../../apps/desktop/src/core/demo';
import {
  expandWholeTextDiff,
  expansionRows,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/model/textDiffExpansion';

describe('palette diff context', () => {
  it('starts with three context lines and exposes the omitted head and tail', () => {
    const diff = demoLargeFileDiff;
    const text = demoFileText(diff.path, false, undefined, true);
    expect(text).not.toBeNull();
    const lines = splitFileLines(text!);
    const hunk = diff.hunks[0];
    expect(hunk.oldStart).toBe(478);
    expect(hunk.lines.map((line) => line.kind)).toEqual([
      'context',
      'context',
      'context',
      'deletion',
      'deletion',
      'addition',
      'addition',
      'addition',
      'context',
      'context',
      'context',
    ]);
    expect(lines).toHaveLength(521);
    expect(expansionRows(diff, lines.length).map((gap) => gap.hidden)).toEqual([477, 35]);

    const whole = expandWholeTextDiff(diff, lines);
    expect(whole.hunks[0].oldStart).toBe(1);
    expect(whole.hunks[0].oldLines).toBe(520);
    expect(whole.hunks[0].newLines).toBe(521);
    expect(
      whole.hunks[0].lines.filter((line) => line.kind !== 'deletion').map((line) => line.content),
    ).toEqual(lines);
    expect(whole.hunks[0].lines.filter((line) => line.kind === 'addition')).toHaveLength(3);
    expect(whole.hunks[0].lines.filter((line) => line.kind === 'deletion')).toHaveLength(2);
    expect(lines.every((line) => line.startsWith('INSERT INTO palette'))).toBe(true);
  });
});
