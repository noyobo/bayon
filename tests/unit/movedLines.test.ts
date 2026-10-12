import { describe, expect, it } from 'bun:test';
import { type DiffHunk, type DiffLine, type FileDiff, markMovedLines } from '@bayon/core';
import {
  DEMO_COMMIT_LAB_PATH,
  demoCommitDiff,
  demoFileDiff,
  demoHistory,
  demoLockfileDiff,
} from '../../apps/desktop/src/core/demo';
import { linePaint } from '../../apps/desktop/src/features/diff/render/diffShared';

function line(kind: DiffLine['kind'], content: string): DiffLine {
  return {
    kind,
    content,
    oldLineNo: kind === 'addition' ? null : 1,
    newLineNo: kind === 'deletion' ? null : 1,
  };
}

function hunk(lines: DiffLine[]): DiffHunk {
  return { header: '@@ -1,1 +1,1 @@', oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines };
}

function file(hunks: DiffHunk[]): FileDiff {
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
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

const BODY = '  return LANES[index % LANES.length];';

describe('moved lines', () => {
  it('marks an identical block and keeps addition or deletion for stage', () => {
    const diff = file([
      hunk([
        line('deletion', BODY),
        line('deletion', '}'),
        line('context', ''),
        line('addition', BODY),
        line('addition', '}'),
      ]),
    ]);
    markMovedLines(diff);
    const moved = diff.hunks[0].lines.filter((row) => row.moved);
    expect(moved.map((row) => row.kind)).toEqual(['deletion', 'deletion', 'addition', 'addition']);
    expect(moved.map((row) => linePaint(row))).toEqual(['moved', 'moved', 'moved', 'moved']);
    expect(linePaint(diff.hunks[0].lines[2])).toBe('context');
  });

  it('leaves a short line and an edited block as real changes', () => {
    const diff = file([
      hunk([line('deletion', 'x'), line('addition', 'x')]),
      hunk([line('deletion', BODY), line('addition', `${BODY} // edited`)]),
    ]);
    markMovedLines(diff);
    expect(diff.hunks.flatMap((row) => row.lines).some((row) => row.moved)).toBe(false);
  });

  it('consumes duplicate added blocks once, in their original order', () => {
    const deleted = Array.from({ length: 3 }, () => line('deletion', BODY));
    const added = Array.from({ length: 2 }, () => line('addition', BODY));
    const diff = file([...deleted, ...added].map((row) => hunk([row])));
    markMovedLines(diff);
    expect(deleted.map((row) => !!row.moved)).toEqual([true, true, false]);
    expect(added.map((row) => !!row.moved)).toEqual([true, true]);
  });

  it('invalidates cached matches after content, kind or block boundaries change', () => {
    const del = line('deletion', BODY);
    const add = line('addition', BODY);
    const diff = file([hunk([del]), hunk([add])]);
    markMovedLines(diff);
    add.content = `${BODY} edited`;
    markMovedLines(diff);
    expect(del.moved).toBeUndefined();
    add.content = BODY;
    markMovedLines(diff);
    expect(del.moved).toBe(true);
    add.kind = 'context';
    markMovedLines(diff);
    expect(del.moved).toBeUndefined();
    add.kind = 'addition';
    markMovedLines(diff);
    diff.hunks[1].lines.push(line('addition', 'extra block line'));
    markMovedLines(diff);
    expect(del.moved).toBeUndefined();
    expect(add.moved).toBeUndefined();
  });

  it('restores cached marks when expanded paints share line objects', () => {
    const del = line('deletion', BODY);
    const add = line('addition', BODY);
    const original = file([hunk([del]), hunk([add])]);
    markMovedLines(original);
    const expanded = file([hunk([del, line('deletion', 'a newly exposed change')]), hunk([add])]);
    markMovedLines(expanded);
    expect(del.moved).toBeUndefined();
    expect(add.moved).toBeUndefined();
    markMovedLines(original);
    expect(del.moved).toBe(true);
    expect(add.moved).toBe(true);
  });

  it('reads lockfile blocks linearly and reuses matching on repeated paints', () => {
    const diff = demoLockfileDiff(true);
    const lines = diff.hunks.flatMap((entry) => entry.lines);
    let reads = 0;
    for (const row of lines) {
      const content = row.content;
      Object.defineProperty(row, 'content', {
        get: () => {
          reads++;
          return content;
        },
      });
    }
    const initial = markMovedLines(diff);
    expect(reads).toBeLessThanOrEqual(lines.length * 4);
    expect(initial).toEqual({
      moved_cached: false,
      addedBlocks: 520,
      deletedBlocks: 520,
      movedLines: 2,
    });
    expect(lines.filter((row) => row.moved).map((row) => row.kind)).toEqual([
      'deletion',
      'addition',
    ]);
    reads = 0;
    expect(markMovedLines(diff).moved_cached).toBe(true);
    expect(reads).toBe(lines.length);
  });

  it('exposes large and small lockfile updates on adjacent demo commits', () => {
    const commits = demoHistory({ skip: 0, limit: 20, refs: [] }, DEMO_COMMIT_LAB_PATH).commits;
    const index = commits.findIndex((commit) => commit.summary === 'perf: large lockfile update');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(commits[index + 1].summary).toBe('perf: small lockfile update');
    const large = demoCommitDiff(commits[index].oid)[0];
    const small = demoCommitDiff(commits[index + 1].oid)[0];
    expect(large.path).toBe('bun.lock');
    expect(small.path).toBe(large.path);
    expect(large.additions).toBe(520);
    expect(large.deletions).toBe(520);
    expect(small.additions).toBe(20);
    expect(
      large.hunks.flatMap((entry) => entry.lines).filter((row) => row.kind === 'context'),
    ).toHaveLength(520);
    expect(
      large.hunks.flatMap((entry) => entry.lines).some((row) => row.content.length > 500),
    ).toBe(true);
  });

  it('demo graph diff reaches a moved block without touching the shared fixture', () => {
    const diff = structuredClone(demoFileDiff);
    markMovedLines(diff);
    const moved = diff.hunks.flatMap((row) => row.lines).filter((row) => row.moved);
    expect(moved.some((row) => row.kind === 'deletion' && row.content === BODY)).toBe(true);
    expect(moved.some((row) => row.kind === 'addition' && row.content === BODY)).toBe(true);
    expect(demoFileDiff.hunks.flatMap((row) => row.lines).some((row) => row.moved)).toBe(false);
  });
});
