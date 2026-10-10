import { afterEach, describe, expect, it } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  changeOffsets,
  readingAnchor,
  readingOffset,
  useDiffReadingPosition,
} from '../../apps/desktop/src/features/diff/interaction/diffReadingPosition';
import { buildFlatDiff } from '../../apps/desktop/src/features/diff/model/flatDiff';
import { diffViewChrome } from '../../apps/desktop/src/features/file-view/fileViewContext';

const diff: FileDiff = {
  path: 'example.ts',
  oldPath: null,
  status: 'modified',
  additions: 1,
  deletions: 1,
  isBinary: false,
  isImage: false,
  hunks: [
    {
      header: '@@ -1,3 +1,3 @@',
      oldStart: 1,
      oldLines: 3,
      newStart: 1,
      newLines: 3,
      lines: [
        { kind: 'context', content: 'before', oldLineNo: 1, newLineNo: 1 },
        { kind: 'deletion', content: 'old', oldLineNo: 2, newLineNo: null },
        { kind: 'addition', content: 'new', oldLineNo: null, newLineNo: 2 },
        { kind: 'context', content: 'after', oldLineNo: 3, newLineNo: 3 },
      ],
    },
  ],
};

afterEach(cleanup);

describe('diff reading context', () => {
  it('restores after geometry changes without undoing deliberate change jumps on repaint', () => {
    const root = document.createElement('div');
    const ref = { current: root };
    const rows = buildFlatDiff(diff, 'split');
    const hook = renderHook(
      ({ rows, wrap }) => useDiffReadingPosition('reading-test', rows, ref, undefined, wrap, 30),
      { initialProps: { rows, wrap: false } },
    );
    act(() => {
      root.scrollTop = 45;
      root.dispatchEvent(new Event('scroll'));
    });
    root.scrollTop = 0;
    hook.rerender({ rows: [...rows], wrap: false });
    expect(root.scrollTop).toBe(0);
    hook.rerender({ rows, wrap: true });
    expect(root.scrollTop).toBeGreaterThan(0);
  });

  it('keeps the first visible code at the same screen position on expansion before scrolling', () => {
    const root = document.createElement('div');
    const ref = { current: root };
    const rows = buildFlatDiff(diff, 'inline');
    const hook = renderHook(
      ({ rows }) => useDiffReadingPosition('first-expand-test', rows, ref, undefined, false, 500),
      { initialProps: { rows } },
    );
    const anchor = readingAnchor(rows, 0)!;
    expect(anchor.fraction).toBe(-1);
    const added = {
      kind: 'line' as const,
      hunkIndex: 0,
      lineIndex: 0,
      pair: null,
      line: { kind: 'context' as const, content: 'revealed', oldLineNo: 0, newLineNo: 0 },
    };
    const expanded = [rows[0], added, ...rows.slice(1)];
    hook.rerender({ rows: expanded });
    expect(root.scrollTop).toBe(20);
    expect(readingOffset(expanded, anchor) - root.scrollTop).toBe(0);
    const expandedDiff = {
      ...diff,
      hunks: [{ ...diff.hunks[0], lines: [added.line, ...diff.hunks[0].lines] }],
    };
    hook.rerender({ rows: buildFlatDiff(expandedDiff, 'split') });
    expect(root.scrollTop).toBe(20);
  });

  it('reserves staging chrome only for working views', () => {
    expect(diffViewChrome('working')).toEqual({
      showChangeBar: true,
      splitGutterPosition: 'inner',
      staging: true,
    });
    expect(diffViewChrome('review')).toEqual({
      showChangeBar: false,
      splitGutterPosition: 'left',
      staging: false,
    });
  });
  it('keeps a deleted-line anchor when inline changes become paired rows', () => {
    const inline = buildFlatDiff(diff, 'inline');
    const split = buildFlatDiff(diff, 'split');
    const top = readingOffset(inline, { side: 'old', line: 2, fraction: 0.25 });
    const anchor = readingAnchor(inline, top)!;
    expect(anchor).toEqual({ side: 'old', line: 2, fraction: 0.25 });
    expect(readingOffset(split, anchor)).toBeGreaterThan(0);
    expect(readingOffset(split, anchor)).toBe(
      readingOffset(split, { side: 'new', line: 2, fraction: 0.25 }),
    );
  });
  it('restores the same line through wrapping and uses a nearby line if it is hidden', () => {
    const rows = buildFlatDiff(diff, 'split');
    const anchor = { side: 'new' as const, line: 3, fraction: 0.5 };
    const tall = () => 40;
    const offset = readingOffset(rows, anchor, tall);
    expect(readingAnchor(rows, offset, tall)).toEqual(anchor);
    const hidden = { side: 'new' as const, line: 4, fraction: 0 };
    expect(readingOffset(rows, hidden)).toBe(readingOffset(rows, { ...hidden, line: 3 }));
  });
  it('calculates change targets using wrapped heights rather than unwrapped fractions', () => {
    const rows = buildFlatDiff(diff, 'split');
    const targets = changeOffsets(rows, () => 40);
    expect(targets).toHaveLength(1);
    expect(targets[0]).toBe(
      rows.findIndex((row) => row.kind === 'pair' && row.left?.kind === 'deletion') * 40,
    );
  });
});
