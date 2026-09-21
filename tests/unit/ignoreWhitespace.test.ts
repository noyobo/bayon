import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { ignoreWhitespaceDiff } from '@bayon/core';

const file = (lines: DiffLine[]): FileDiff => {
  const hunk: DiffHunk = {
    header: '@@ -1 +1 @@',
    oldStart: 1,
    oldLines: lines.length,
    newStart: 1,
    newLines: lines.length,
    lines,
  };
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    hunks: [hunk],
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: lines.filter((l) => l.kind === 'addition').length,
    deletions: lines.filter((l) => l.kind === 'deletion').length,
    oldBytes: null,
    newBytes: null,
  };
};

describe('ignoreWhitespaceDiff', () => {
  it('drops a hunk that only changes indentation', () => {
    const next = ignoreWhitespaceDiff(
      file([
        { kind: 'deletion', oldLineNo: 1, newLineNo: null, content: '    return x;' },
        { kind: 'addition', oldLineNo: null, newLineNo: 1, content: '  return x;' },
      ]),
    );
    expect(next.hunks).toHaveLength(0);
    expect(next.additions).toBe(0);
    expect(next.deletions).toBe(0);
  });

  it('keeps a real token change next to a whitespace-only pair', () => {
    const next = ignoreWhitespaceDiff(
      file([
        { kind: 'deletion', oldLineNo: 1, newLineNo: null, content: '  foo' },
        { kind: 'addition', oldLineNo: null, newLineNo: 1, content: 'foo' },
        { kind: 'deletion', oldLineNo: 2, newLineNo: null, content: 'alpha' },
        { kind: 'addition', oldLineNo: null, newLineNo: 2, content: 'beta' },
      ]),
    );
    expect(next.hunks).toHaveLength(1);
    expect(next.hunks[0].lines.map((l) => l.content)).toEqual(['alpha', 'beta']);
    expect(next.additions).toBe(1);
    expect(next.deletions).toBe(1);
  });
});
