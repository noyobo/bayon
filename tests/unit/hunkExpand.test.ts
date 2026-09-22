import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { changeBarBlocks } from '../../apps/desktop/src/features/diff/changeBar';
import { combineWorkingCopyDiffs } from '../../apps/desktop/src/features/diff/diffDocument';
import {
  assembleWorkingCopyPaint,
  expandFromSide,
} from '../../apps/desktop/src/features/diff/diffPaint';
import {
  contentReachesBottom,
  eofRule,
  hunkRule,
} from '../../apps/desktop/src/features/diff/diffRow';
import {
  applyOriginalHunkIndex,
  originalHunkIndexes,
} from '../../apps/desktop/src/features/diff/flatDiff';
import {
  combinedExpansionRows,
  DEFAULT_EXPAND_STEP,
  expandClickTarget,
  expandTextDiffHunk,
  expandWholeTextDiff,
  expansionRows,
  getHunkExpansionType,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/textDiffExpansion';
import {
  EXPAND_H,
  expandChromeClass,
  expandRowHeight,
  flatRowHeight,
  flattenInlineDiff,
  flattenSplitDiff,
  HEADER_H,
  isDiffFullyExpanded,
  LINE_H,
  lastExpandChromeIndex,
} from '../../apps/desktop/src/features/diff/VirtualDiff';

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

/** Expand chrome from one side's line count — what the paint seam hands FlatDiff. */
function chromeOf(diff: FileDiff, lineCount: number | null) {
  if (lineCount == null) return isDiffFullyExpanded(diff, null) ? { gaps: [], eof: true } : null;
  return { gaps: expansionRows(diff, lineCount), eof: isDiffFullyExpanded(diff, lineCount) };
}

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

  it('keeps the gaps between hunks but drops the EOF bar when no line count is known', () => {
    const diff = file([hunk(1, 8, 1, 12), hunk(24, 9, 25, 12)]);
    expect(expansionRows(diff, 80)).toHaveLength(2);
    // Lazy file text: the bar between hunks comes from the hunk bounds alone.
    expect(expansionRows(diff, null)).toEqual([
      { at: 1, hunkIndex: 1, buttons: ['all'], hidden: 12 },
    ]);
    expect(isDiffFullyExpanded(diff, null)).toBe(false);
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

describe('combinedExpansionRows', () => {
  it('keeps each side header buttons when hunks are interleaved', () => {
    const staged = file([
      hunk(10, 4, 10, 4, [line(10, 10, 'a')]),
      hunk(80, 4, 80, 4, [line(80, 80, 'b')]),
    ]);
    const unstaged = file([hunk(40, 4, 40, 4, [line(40, 40, 'c')])]);
    const combined = combineWorkingCopyDiffs(unstaged, staged);
    const rows = combinedExpansionRows(unstaged, staged, 120, 120, combined!.origin);
    const both = rows.find(
      (row) => row.staged && row.buttons.includes('down') && row.buttons.includes('up'),
    );
    expect(both).toMatchObject({ at: 2, hunkIndex: 1, staged: true });
    expect(expandClickTarget(both!.hunkIndex, 'down', both!.buttons)).toEqual({
      hunkIndex: 0,
      kind: 'down',
    });

    const flat = flattenInlineDiff(combined!.diff, { gaps: rows, eof: false });
    const headers = flat.filter((row) => row.kind === 'header');
    expect(headers.map((row) => (row.kind === 'header' ? row.buttons : null))).toEqual([
      ['up'],
      ['up'],
      ['down', 'up'],
    ]);
    expect(headers[1]).toMatchObject({ staged: false, expandHunk: 0 });
    expect(headers[2]).toMatchObject({ staged: true, expandHunk: 1 });
    const beforeLast = flat[flat.indexOf(headers[2]!) - 1];
    expect(beforeLast).toMatchObject({
      kind: 'expand',
      buttons: ['down'],
      staged: false,
      hunkIndex: 0,
    });
  });
});

describe('expandClickTarget', () => {
  it('Expand Down on a long gap grows the previous hunk', () => {
    expect(expandClickTarget(1, 'down', ['down', 'up'])).toEqual({ hunkIndex: 0, kind: 'down' });
    expect(expandClickTarget(1, 'up', ['down', 'up'])).toEqual({ hunkIndex: 1, kind: 'up' });
  });

  it('Expand Down at EOF targets the last hunk', () => {
    expect(expandClickTarget(0, 'down', ['down'])).toEqual({ hunkIndex: 0, kind: 'down' });
  });

  it('Expand All on a short gap grows the later hunk up', () => {
    expect(expandClickTarget(1, 'all', ['all'])).toEqual({ hunkIndex: 1, kind: 'up' });
  });

  it('maps expansionRows long-gap Down through the hunk above', () => {
    const prev = hunk(1, 8, 1, 8);
    const next = hunk(1 + 8 + DEFAULT_EXPAND_STEP + 1, 4, 1 + 8 + DEFAULT_EXPAND_STEP + 1, 4);
    const gap = expansionRows(file([prev, next]), 80).find(
      (row) => row.buttons[0] === 'down' && row.buttons.includes('up'),
    );
    expect(gap).toBeDefined();
    expect(expandClickTarget(gap!.hunkIndex, 'down', gap!.buttons).hunkIndex).toBe(0);
    expect(expandClickTarget(gap!.hunkIndex, 'up', gap!.buttons).hunkIndex).toBe(1);
  });

  it('ExpandBar routes clicks through expandClickTarget', () => {
    const fs = require('fs');
    const path = require('path');
    const chrome = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/diffChrome.tsx'),
      'utf8',
    );
    const virtual = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/VirtualDiff.tsx'),
      'utf8',
    );
    expect(chrome).toContain('expandClickTarget(hunkIndex, button, buttons)');
    expect(chrome).toContain('triggerClassName="flex h-full w-10"');
    expect(chrome).toContain('hover:before:top-px');
    expect(chrome).toContain('hover:before:bottom-px');
    expect(chrome).toContain('hover:before:bg-surface-overlay');
    expect(chrome).not.toContain('hover:bg-surface-overlay hover:text-muted');
    expect(chrome).toContain('ChevronDown');
    expect(chrome).toContain('ChevronUp');
    expect(chrome).toContain('ChevronsUpDown');
    expect(chrome).toContain('expandPlace(split)');
    expect(virtual).toContain('lastExpandChromeIndex');
    expect(virtual).not.toContain("i === buttons.length - 1 && 'border-b border-border-subtle'");
  });
});

describe('lastExpandChromeIndex', () => {
  it('picks the trailing unmodified bar, not a mid-file header stack', () => {
    const diff = file([
      hunk(1, 2, 1, 2, [line(1, 1, 'a'), line(2, 2, 'b')]),
      hunk(40, 2, 40, 2, [line(40, 40, 'c'), line(41, 41, 'd')]),
    ]);
    const rows = flattenInlineDiff(diff, chromeOf(diff, 81));
    const last = lastExpandChromeIndex(rows);
    expect(rows[last]?.kind).toBe('expand');
    const mid = rows.findIndex((row) => row.kind === 'header' && row.buttons);
    expect(mid).toBeGreaterThanOrEqual(0);
    expect(last).toBeGreaterThan(mid);
  });

  it('is -1 when the diff has no expand chrome', () => {
    expect(
      lastExpandChromeIndex(flattenInlineDiff(file([hunk(1, 1, 1, 1, [line(1, 1, 'a')])]))),
    ).toBe(-1);
  });

  it('puts border-b only on the last expand chrome', () => {
    expect(expandChromeClass(false)).toContain('bg-diff-chrome');
    expect(expandChromeClass(false)).not.toContain('border-b');
    expect(expandChromeClass(true)).toContain('border-b');
    expect(expandChromeClass(true)).not.toContain('border-t');
  });
});

describe('expandRowHeight', () => {
  it('matches hunk header height for solo and stacked expand rows', () => {
    expect(EXPAND_H).toBe(HEADER_H);
    expect(expandRowHeight(['down'])).toBe(HEADER_H);
    expect(expandRowHeight(['up'])).toBe(HEADER_H);
    expect(expandRowHeight(['all'])).toBe(HEADER_H);
    expect(expandRowHeight(['down', 'up'])).toBe(HEADER_H);
  });

  it('keeps code lines on LINE_H and chrome (header / expand) on HEADER_H', () => {
    const sample = line(1, 1, 'L1');
    expect(HEADER_H).toBe(LINE_H);
    expect(flatRowHeight({ kind: 'header', hunkIndex: 0, header: '@@' })).toBe(HEADER_H);
    expect(flatRowHeight({ kind: 'header', hunkIndex: 0, header: '@@', buttons: ['up'] })).toBe(
      HEADER_H,
    );
    expect(flatRowHeight({ kind: 'header', hunkIndex: 0, header: '@@', buttons: ['all'] })).toBe(
      HEADER_H,
    );
    expect(
      flatRowHeight({ kind: 'header', hunkIndex: 0, header: '@@', buttons: ['down', 'up'] }),
    ).toBe(HEADER_H);
    expect(
      flatRowHeight({ kind: 'line', line: sample, pair: null, hunkIndex: 0, lineIndex: 0 }),
    ).toBe(LINE_H);
    expect(flatRowHeight({ kind: 'pair', left: sample, right: null, hunkIndex: 0 })).toBe(LINE_H);
    expect(flatRowHeight({ kind: 'eof', hunkIndex: 0 })).toBe(LINE_H);
    expect(flatRowHeight({ kind: 'expand', hunkIndex: 0, buttons: ['down'], hidden: 4 })).toBe(
      HEADER_H,
    );
  });

  it('both painters take row height from diffRow', () => {
    const fs = require('fs');
    const path = require('path');
    const root = path.join(__dirname, '../../apps/desktop/src/features/diff');
    const virtual = fs.readFileSync(path.join(root, 'VirtualDiff.tsx'), 'utf8');
    const viewer = fs.readFileSync(path.join(root, 'DiffViewer.tsx'), 'utf8');
    const row = fs.readFileSync(path.join(root, 'diffRow.tsx'), 'utf8');
    expect(row).toContain('HEADER_H');
    expect(virtual).toContain('HEADER_H');
    expect(viewer).toContain('HEADER_H');
    expect(virtual).toContain('placedRow');
    expect(viewer).toContain('rowStyle');
    expect(viewer).not.toContain('minHeight: expandHeight');
    expect(viewer).not.toContain('py-1');
    expect(viewer).toContain('expandChromeClass(!!lastExpand)');
    expect(viewer).toContain('expandChromeClass(gap.at === lastGapAt)');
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

  it('Expand Down on a long gap grows the hunk above, not the hunk below', () => {
    const prevLines = numbered.slice(0, 8).map((content, i) => line(i + 1, i + 1, content));
    const nextStart = 1 + 8 + DEFAULT_EXPAND_STEP + 1;
    const nextLines = numbered
      .slice(nextStart - 1, nextStart + 3)
      .map((content, i) => line(nextStart + i, nextStart + i, content));
    const prev = hunk(1, 8, 1, 8, prevLines);
    const later = hunk(nextStart, 4, nextStart, 4, nextLines);
    const gap = expansionRows(file([prev, later]), 80).find(
      (row) => row.buttons.includes('up') && row.buttons.includes('down'),
    );
    const { hunkIndex, kind } = expandClickTarget(gap!.hunkIndex, 'down', gap!.buttons);
    const result = expandTextDiffHunk(file([prev, later]), hunkIndex, kind, numbered);
    expect(result?.hunks).toHaveLength(2);
    expect(result?.hunks[0].newLines).toBe(28);
    expect(result?.hunks[0].lines.at(-1)).toEqual(line(28, 28, 'L28'));
    expect(result?.hunks[1].newStart).toBe(nextStart);
    expect(result?.hunks[1].newLines).toBe(4);
  });
});

describe('isDiffFullyExpanded', () => {
  it('shows EOF for a new file, a deleted file, a short file, and a fully expanded file', () => {
    const added = file(
      [hunk(0, 0, 1, 3, [line(1, 0, 'a'), line(2, 0, 'b'), line(3, 0, 'c')])],
      'new',
    );
    expect(isDiffFullyExpanded(added, null)).toBe(true);
    expect(flattenInlineDiff(added).at(-1)?.kind).toBe('eof');
    expect(flattenSplitDiff(added).at(-1)?.kind).toBe('eof');

    expect(isDiffFullyExpanded(file([hunk(1, 4, 0, 0)], 'deleted'), null)).toBe(true);

    const short = file([hunk(1, 5, 1, 5, [line(5, 5, 'end')])]);
    expect(isDiffFullyExpanded(short, 5)).toBe(true);
    expect(flattenInlineDiff(short, chromeOf(short, 5)).at(-1)?.kind).toBe('eof');
    expect(isDiffFullyExpanded(short, null)).toBe(false);

    const partial = file([hunk(40, 8, 40, 8)]);
    expect(isDiffFullyExpanded(partial, 80)).toBe(false);
    const whole = expandWholeTextDiff(file([hunk(21, 2, 21, 2, [line(21, 21, 'L21')])]), numbered);
    expect(isDiffFullyExpanded(whole, numbered.length)).toBe(true);
    expect(flattenInlineDiff(whole, chromeOf(whole, numbered.length)).at(-1)?.kind).toBe('eof');
  });

  it('drops the edge that would stack with the neighbor rule', () => {
    expect(hunkRule(true)).toContain('inset_0_-1px_0');
    expect(hunkRule(true)).not.toContain('inset_0_1px_0');
    expect(hunkRule(false, true)).toContain('inset_0_1px_0');
    expect(hunkRule(false, true)).not.toContain('inset_0_-1px_0');
    expect(hunkRule(false)).toContain('inset_0_1px_0');
    expect(hunkRule(false)).toContain('inset_0_-1px_0');
    expect(eofRule()).toContain('bg-diff-chrome');
    expect(eofRule()).toContain('inset_0_1px_0');
    expect(eofRule()).toContain('inset_0_-1px_0');
    expect(eofRule(true)).toContain('inset_0_1px_0');
    expect(eofRule(true)).not.toContain('inset_0_-1px_0');
  });

  it('contentReachesBottom uses painted height, not minHeight fill', () => {
    const scroll = document.createElement('div');
    Object.defineProperty(scroll, 'clientHeight', { value: 200 });
    const short = document.createElement('div');
    short.dataset.diffContentH = '80';
    scroll.append(short);
    expect(contentReachesBottom(scroll)).toBe(false);
    short.dataset.diffContentH = '200';
    expect(contentReachesBottom(scroll)).toBe(true);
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

  it('marks EOF when the expanded file reaches the end, and keeps git hunk indexes', () => {
    const first = line(21, 21, 'L21');
    const second = line(50, 50, 'L50');
    first.kind = 'addition';
    second.kind = 'addition';
    const original = file([hunk(21, 1, 21, 1, [first]), hunk(50, 1, 50, 1, [second])]);
    const whole = expandWholeTextDiff(original, numbered);
    const chrome = expandFromSide(whole, numbered.length, true, true, () => {});
    expect(chrome).toMatchObject({ gaps: [], eof: true });
    expect(flattenInlineDiff(whole, chrome).at(-1)?.kind).toBe('eof');
    expect(whole.hunks).toHaveLength(1);

    const rows = flattenInlineDiff(whole, chrome);
    applyOriginalHunkIndex(rows, originalHunkIndexes(original));
    const changed = rows.flatMap((row) =>
      row.kind === 'line' && row.line.kind !== 'context' ? [row.hunkIndex] : [],
    );
    expect(changed).toEqual([0, 1]);
    expect(changeBarBlocks(rows, 'inline').map((block) => block.hunkIndex)).toEqual([0, 1]);
  });

  it('keeps the whole file painted after a mixed stage (combine then expand once)', () => {
    const unstagedLine = line(21, 21, 'L21');
    unstagedLine.kind = 'addition';
    const stagedLine = line(50, 50, 'L50');
    stagedLine.kind = 'addition';
    const unstaged = file([hunk(21, 1, 21, 1, [unstagedLine])]);
    const staged = file([hunk(50, 1, 50, 1, [stagedLine])]);
    const side = (original: FileDiff) => ({
      original,
      shown: original,
      expand: () => {},
      expandable: true,
      lineCount: numbered.length,
      lines: numbered,
    });
    const paint = assembleWorkingCopyPaint({
      shown: unstaged,
      sides: { unstaged: side(unstaged), staged: side(staged) },
      expand: () => {},
      expandable: true,
      lineCount: numbered.length,
      wholeFile: true,
    });
    expect(paint?.diff.hunks).toHaveLength(1);
    expect(paint?.diff.hunks[0].newLines).toBe(80);
    expect(paint?.expand?.eof).toBe(true);
    expect(paint?.origin).toEqual([
      { staged: false, index: 0 },
      { staged: true, index: 0 },
    ]);
    expect(paint?.stageSource?.hunks).toHaveLength(2);

    const rows = flattenInlineDiff(paint!.diff, {
      gaps: paint!.expand!.gaps,
      eof: paint!.expand!.eof,
    });
    applyOriginalHunkIndex(rows, originalHunkIndexes(paint!.stageSource!));
    expect(changeBarBlocks(rows, 'inline').map((block) => block.hunkIndex)).toEqual([0, 1]);
  });
});

describe('splitFileLines', () => {
  it('drops a trailing newline so line 1 is the first row', () => {
    expect(splitFileLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitFileLines('a\nb')).toEqual(['a', 'b']);
    expect(splitFileLines('')).toEqual([]);
  });
});
