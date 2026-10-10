import { describe, expect, it } from 'bun:test';
import { type DiffHunk, type DiffLine, type FileDiff, markMovedLines } from '@bayon/core';
import { demoFileDiff } from '../../apps/desktop/src/core/demo';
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

  it('demo graph diff reaches a moved block without touching the shared fixture', () => {
    const diff = structuredClone(demoFileDiff);
    markMovedLines(diff);
    const moved = diff.hunks.flatMap((row) => row.lines).filter((row) => row.moved);
    expect(moved.some((row) => row.kind === 'deletion' && row.content === BODY)).toBe(true);
    expect(moved.some((row) => row.kind === 'addition' && row.content === BODY)).toBe(true);
    expect(demoFileDiff.hunks.flatMap((row) => row.lines).some((row) => row.moved)).toBe(false);
  });
});
