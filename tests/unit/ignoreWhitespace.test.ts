import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { ignoreWhitespaceDiff } from '@bayon/core';
import { DEMO_WS_STAGED_PATH, demoFileDiffFor, demoStatus } from '../../apps/desktop/src/core/demo';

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

  it('demo staged whitespace file is staged, and ignore whitespace empties it', () => {
    const row = demoStatus.files.find((file) => file.path === DEMO_WS_STAGED_PATH);
    expect(row).toEqual({
      path: DEMO_WS_STAGED_PATH,
      origPath: null,
      staged: 'modified',
      unstaged: null,
    });
    const staged = demoFileDiffFor(DEMO_WS_STAGED_PATH, true);
    expect(staged.hunks.length).toBeGreaterThan(0);
    expect(ignoreWhitespaceDiff(staged).hunks).toHaveLength(0);
    expect(demoFileDiffFor(DEMO_WS_STAGED_PATH, false).hunks).toHaveLength(0);
  });
});
