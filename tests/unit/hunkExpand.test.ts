import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import {
  DEFAULT_EXPAND_STEP,
  expandTextDiffHunk,
  expandWholeTextDiff,
  expansionRows,
  getHunkExpansionType,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/textDiffExpansion';

function line(newLineNo: number, oldLineNo: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo, newLineNo, content };
}

function hunk(
  oldStart: number,
  oldLines: number,
  newStart: number,
  newLines: number,
  lines: DiffLine[] = [],
): DiffHunk {
  return {
    header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`,
    oldStart,
    oldLines,
    newStart,
    newLines,
    lines,
  };
}

function file(hunks: DiffHunk[], status: FileDiff['status'] = 'modified'): FileDiff {
  return {
    path: 'a.ts',
    oldPath: null,
    status,
    hunks,
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: 0,
    deletions: 0,
    oldBytes: null,
    newBytes: null,
  };
}

const numbered = Array.from({ length: 80 }, (_, i) => `L${i + 1}`);

describe('expansionRows', () => {
  it('offers Expand Up when the first hunk is not the start of the file', () => {
    const rows = expansionRows(file([hunk(40, 8, 40, 10)]), 80);
    expect(rows[0]).toEqual({ at: 0, hunkIndex: 0, buttons: ['up'], hidden: 39 });
    expect(rows[rows.length - 1]).toEqual({ at: 1, hunkIndex: 0, buttons: ['down'], hidden: 31 });
  });

  it('offers Expand All for a short gap and Expand Down at EOF', () => {
    const rows = expansionRows(file([hunk(1, 8, 1, 12), hunk(24, 9, 25, 12)]), 80);
    expect(rows).toContainEqual({ at: 1, hunkIndex: 1, buttons: ['all'], hidden: 12 });
    expect(rows[rows.length - 1]).toEqual({ at: 2, hunkIndex: 1, buttons: ['down'], hidden: 44 });
  });

  it('offers Expand Down then Expand Up for a long gap', () => {
    const prev = hunk(1, 8, 1, 8);
    const next = hunk(1 + 8 + DEFAULT_EXPAND_STEP + 1, 4, 1 + 8 + DEFAULT_EXPAND_STEP + 1, 4);
    expect(getHunkExpansionType(1, next, prev)).toBe('both');
    expect(expansionRows(file([prev, next]), 80)).toContainEqual({
      at: 1,
      hunkIndex: 1,
      buttons: ['down', 'up'],
      hidden: 21,
    });
  });

  it('skips new, deleted, and binary files', () => {
    expect(expansionRows(file([hunk(0, 0, 1, 20)], 'new'), 20)).toEqual([]);
    expect(expansionRows(file([hunk(1, 20, 0, 0)], 'deleted'), 0)).toEqual([]);
    expect(expansionRows({ ...file([hunk(1, 5, 1, 7)]), isBinary: true }, 40)).toEqual([]);
  });

  it('does not offer Expand Down when the last hunk already reaches EOF', () => {
    const rows = expansionRows(file([hunk(1, 5, 1, 7, [line(7, 5, 'end')])]), 7);
    expect(rows.some((r) => r.buttons.includes('down'))).toBe(false);
  });
});

describe('expandTextDiffHunk', () => {
  it('splices 20 new-file lines above a hunk', () => {
    const start = hunk(21, 3, 21, 3, [
      line(21, 21, 'L21'),
      line(22, 22, 'L22'),
      line(23, 23, 'L23'),
    ]);
    const next = expandTextDiffHunk(file([start]), 0, 'up', numbered);
    expect(next?.hunks).toHaveLength(1);
    expect(next?.hunks[0].newStart).toBe(1);
    expect(next?.hunks[0].newLines).toBe(23);
    expect(next?.hunks[0].lines[0]).toEqual(line(1, 1, 'L1'));
    expect(next?.hunks[0].lines[19]).toEqual(line(20, 20, 'L20'));
    expect(next?.hunks[0].header).toBe('@@ -1,23 +1,23 @@');
  });

  it('Expand All on a short gap merges the two hunks', () => {
    const a = hunk(1, 4, 1, 4, [
      line(1, 1, 'L1'),
      line(2, 2, 'L2'),
      line(3, 3, 'L3'),
      line(4, 4, 'L4'),
    ]);
    const b = hunk(12, 3, 12, 3, [line(12, 12, 'L12'), line(13, 13, 'L13'), line(14, 14, 'L14')]);
    expect(getHunkExpansionType(1, b, a)).toBe('short');
    const next = expandTextDiffHunk(file([a, b]), 1, 'up', numbered);
    expect(next?.hunks).toHaveLength(1);
    expect(next?.hunks[0].newStart).toBe(1);
    expect(next?.hunks[0].newLines).toBe(14);
    expect(next?.hunks[0].lines.map((l) => l.content)).toEqual(numbered.slice(0, 14));
  });

  it('Expand Down appends lines after the last hunk', () => {
    const start = hunk(1, 3, 1, 3, [line(1, 1, 'L1'), line(2, 2, 'L2'), line(3, 3, 'L3')]);
    const next = expandTextDiffHunk(file([start]), 0, 'down', numbered);
    expect(next?.hunks[0].newLines).toBe(23);
    expect(next?.hunks[0].lines.at(-1)).toEqual(line(23, 23, 'L23'));
  });
});

describe('expandWholeTextDiff', () => {
  it('grows every hunk from file text into one hunk covering the file', () => {
    const a = hunk(21, 2, 21, 2, [line(21, 21, 'L21'), line(22, 22, 'L22')]);
    const b = hunk(50, 2, 50, 2, [line(50, 50, 'L50'), line(51, 51, 'L51')]);
    const whole = expandWholeTextDiff(file([a, b]), numbered);
    expect(whole.hunks).toHaveLength(1);
    expect(whole.hunks[0].newStart).toBe(1);
    expect(whole.hunks[0].newLines).toBe(80);
    expect(whole.hunks[0].lines).toHaveLength(80);
    expect(whole.hunks[0].lines[0].content).toBe('L1');
    expect(whole.hunks[0].lines[79].content).toBe('L80');
  });
});

describe('splitFileLines', () => {
  it('drops a trailing newline so line 1 is the first row', () => {
    expect(splitFileLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitFileLines('a\nb')).toEqual(['a', 'b']);
    expect(splitFileLines('')).toEqual([]);
  });
});
