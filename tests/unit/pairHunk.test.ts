import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine } from '@bayon/core';
import { isOneSidedDiff, pairHunkLines, pairSides } from '@bayon/core';
import {
  DEMO_ARCHITECTURE_PATH,
  DEMO_UNSTAGED_DELETE_PATH,
  demoFileDiff,
  demoFileDiffFor,
} from '../../apps/desktop/src/core/demo';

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
  it('leaves unrelated replacements unpaired', () => {
    const pairs = pairHunkLines(
      hunk([del(1, 'alpha'), del(2, 'beta'), add(1, 'one'), add(2, 'two'), add(3, 'three')]),
    );
    expect(pairs.map((pair) => [pair.left?.content ?? null, pair.right?.content ?? null])).toEqual([
      ['alpha', null],
      ['beta', null],
      [null, 'one'],
      [null, 'two'],
      [null, 'three'],
    ]);
  });

  it('pairs the shifted load lines in the demo diff', () => {
    const hunk = demoFileDiff.hunks.find((item) =>
      item.lines.some((line) => line.content.includes('logger.info')),
    );
    if (!hunk) throw new Error('demo diff is missing the load hunk');
    const pairs = pairHunkLines(hunk).map((pair) => [
      pair.left?.content ?? null,
      pair.right?.content ?? null,
    ]);
    expect(pairs).toEqual([
      ['// cache', '// cache'],
      ['function load(id) {', 'function load(userId) {'],
      [null, '  logger.info(userId);'],
      ['  return db.get(id);', '  return db.get(userId);'],
      ['}', '}'],
    ]);
  });

  it('anchors identical lines so an insertion is not paired with them', () => {
    const pairs = pairHunkLines(
      hunk([
        del(1, 'const count = items.length;'),
        del(2, 'return count;'),
        add(1, 'const count = items.length;'),
        add(2, 'const extra = true;'),
        add(3, 'return count;'),
      ]),
    );
    expect(pairs.map((pair) => [pair.left?.content ?? null, pair.right?.content ?? null])).toEqual([
      ['const count = items.length;', 'const count = items.length;'],
      [null, 'const extra = true;'],
      ['return count;', 'return count;'],
    ]);
  });

  it('does not pair statements that share punctuation but not words', () => {
    const pairs = pairHunkLines(
      hunk([
        del(1, 'const label = name;'),
        del(2, 'const extra = true;'),
        add(1, 'let title = name;'),
        add(2, 'let flag = false;'),
      ]),
    );
    expect(pairs.map((pair) => [pair.left?.content ?? null, pair.right?.content ?? null])).toEqual([
      ['const label = name;', null],
      ['const extra = true;', null],
      [null, 'let title = name;'],
      [null, 'let flag = false;'],
    ]);
  });

  it('keeps a single-line edit as one row', () => {
    const pairs = pairHunkLines(hunk([del(1, 'foo'), add(1, 'fooBar')]));
    expect(pairs).toHaveLength(1);
    expect(pairs[0].left?.content).toBe('foo');
    expect(pairs[0].right?.content).toBe('fooBar');
  });

  it('aligns a one-sided hunk the same way without the pairing work', () => {
    for (const size of [1, 2, 5, 40]) {
      const contents = Array.from({ length: size }, (_, i) => `const row${i} = ${i};`);
      const added = contents.map((content, i) => add(i + 1, content));
      const removed = contents.map((content, i) => del(i + 1, content));
      const viaPairSides = (lines: DiffLine[], side: 'old' | 'new') =>
        pairSides(
          side === 'old' ? lines.map((line) => line.content) : [],
          side === 'new' ? lines.map((line) => line.content) : [],
        ).map((step) => ({
          left: step.a === null ? null : (removed[step.a] ?? null),
          right: step.b === null ? null : (added[step.b] ?? null),
        }));
      expect(pairHunkLines(hunk(added))).toEqual(viaPairSides(added, 'new'));
      expect(pairHunkLines(hunk(removed))).toEqual(viaPairSides(removed, 'old'));
    }
  });

  it('leaves every demo one-sided file row without a counterpart', () => {
    for (const path of [DEMO_ARCHITECTURE_PATH, DEMO_UNSTAGED_DELETE_PATH]) {
      const diff = demoFileDiffFor(path);
      expect(isOneSidedDiff(diff)).toBe(true);
      const pairs = diff.hunks.flatMap((item) => pairHunkLines(item));
      expect(pairs.length).toBeGreaterThan(0);
      expect(pairs.every((pair) => !pair.left || !pair.right)).toBe(true);
    }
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
