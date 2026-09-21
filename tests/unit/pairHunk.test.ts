import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine } from '@bayon/core';
import { MAX_ALIGNMENT_CELLS, pairHunkLines } from '@bayon/core';

const del = (n: number, content: string): DiffLine => ({
  kind: 'deletion',
  oldLineNo: n,
  newLineNo: null,
  content,
});
const add = (n: number, content: string): DiffLine => ({
  kind: 'addition',
  oldLineNo: null,
  newLineNo: n,
  content,
});
const ctx = (n: number, content: string): DiffLine => ({
  kind: 'context',
  oldLineNo: n,
  newLineNo: n,
  content,
});

function hunk(lines: DiffLine[]): DiffHunk {
  return { header: '@@ -1 +1 @@', oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines };
}

describe('pairHunkLines', () => {
  it('does not force unrelated additions onto leading deletions', () => {
    const pairs = pairHunkLines(
      hunk([
        del(1, 'alpha'),
        del(2, 'beta'),
        del(3, 'gamma'),
        add(1, 'unrelated one'),
        add(2, 'unrelated two'),
        add(3, 'unrelated three'),
        add(4, 'unrelated four'),
        add(5, 'unrelated five'),
      ]),
    );
    const changed = pairs.filter((pair) => pair.left && pair.right && pair.left !== pair.right);
    expect(changed).toHaveLength(0);
    expect(pairs.filter((pair) => pair.left && !pair.right)).toHaveLength(3);
    expect(pairs.filter((pair) => !pair.left && pair.right)).toHaveLength(5);
  });

  it('keeps a single-line edit as one modification', () => {
    const pairs = pairHunkLines(hunk([del(1, 'foo'), add(1, 'fooBar')]));
    expect(pairs).toHaveLength(1);
    expect(pairs[0].left?.content).toBe('foo');
    expect(pairs[0].right?.content).toBe('fooBar');
  });

  it('pairs similar lines across a block edit', () => {
    const pairs = pairHunkLines(hunk([del(1, 'old one'), del(2, 'old two'), add(1, 'new one')]));
    expect(pairs).toHaveLength(2);
    const matched = pairs.find((pair) => pair.left?.content === 'old one');
    expect(matched?.right?.content).toBe('new one');
  });

  it('falls back to positional pairing when the alignment table is too large', () => {
    const removed = Array.from({ length: 65 }, (_, i) => del(i + 1, `left-${i}`));
    const added = Array.from({ length: 65 }, (_, i) => add(i + 1, `right-${i}-zzzz`));
    expect(removed.length * added.length).toBeGreaterThan(MAX_ALIGNMENT_CELLS);
    const pairs = pairHunkLines(hunk([...removed, ...added]));
    expect(pairs[0].left?.content).toBe('left-0');
    expect(pairs[0].right?.content).toBe('right-0-zzzz');
  });

  it('flushes pending edits before context', () => {
    const pairs = pairHunkLines(
      hunk([ctx(1, 'before'), del(2, 'old'), add(2, 'new'), ctx(3, 'after')]),
    );
    expect(pairs).toHaveLength(3);
    expect(pairs[1].left?.content).toBe('old');
    expect(pairs[1].right?.content).toBe('new');
  });
});
