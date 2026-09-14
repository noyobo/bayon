import { describe, expect, it } from 'bun:test';
import type { FileDiff } from '@angkorgit/core';
import {
  isGatedLargeText,
  isGatedLargeTextDiff,
  isLargeDiffRevealed,
  isLargeTextDiff,
  isLargeTextLines,
  MAX_CHARACTERS_PER_LINE,
  MAX_REASONABLE_DIFF_CHARS,
  resetRevealedLargeDiffs,
  revealLargeDiff,
} from '../../apps/desktop/src/features/diff/largeTextDiff';

function file(lines: string[], extra: Partial<FileDiff> = {}): FileDiff {
  return {
    path: 'a.js',
    oldPath: null,
    status: 'modified',
    hunks: [
      {
        header: '@@ -1,1 +1,1 @@',
        oldStart: 1,
        oldLines: lines.length,
        newStart: 1,
        newLines: lines.length,
        lines: lines.map((content, i) => ({
          kind: 'addition',
          oldLineNo: null,
          newLineNo: i + 1,
          content,
        })),
      },
    ],
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: lines.length,
    deletions: 0,
    oldBytes: null,
    newBytes: null,
    ...extra,
  };
}

describe('isLargeTextLines', () => {
  it('gates blame the same way as a diff', () => {
    expect(isLargeTextLines(['const x = 1;'])).toBe(false);
    expect(isLargeTextLines(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)])).toBe(true);
  });
});

describe('isLargeTextDiff', () => {
  it('lets a short text diff through', () => {
    expect(isLargeTextDiff(file(['const x = 1;']))).toBe(false);
    expect(isLargeTextDiff(file(['x'.repeat(MAX_CHARACTERS_PER_LINE)]))).toBe(false);
  });

  it('gates a line longer than 5000 characters', () => {
    expect(isLargeTextDiff(file(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)]))).toBe(true);
  });

  it('gates when hunk contents reach the ~4.4MB cap', () => {
    const chunk = 'x'.repeat(4000);
    const n = Math.ceil(MAX_REASONABLE_DIFF_CHARS / chunk.length);
    expect(isLargeTextDiff(file(Array.from({ length: n }, () => chunk)))).toBe(true);
  });

  it('skips binary and image diffs', () => {
    const huge = file(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)]);
    expect(isLargeTextDiff({ ...huge, isBinary: true })).toBe(false);
    expect(isLargeTextDiff({ ...huge, isImage: true })).toBe(false);
  });
});

describe('revealLargeDiff', () => {
  it('keeps Show Diff off after leaving the file', () => {
    resetRevealedLargeDiffs();
    const huge = file(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)], { path: 'vendor/yarn.js' });
    const other = file(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)], { path: 'other.js' });
    expect(isGatedLargeTextDiff(huge)).toBe(true);
    revealLargeDiff(huge.path);
    expect(isLargeDiffRevealed(huge.path)).toBe(true);
    expect(isGatedLargeTextDiff(huge)).toBe(false);
    expect(isGatedLargeTextDiff(other)).toBe(true);
    expect(isGatedLargeTextDiff({ ...huge })).toBe(false);
    expect(isGatedLargeText(huge.path, ['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)])).toBe(false);
  });
});
