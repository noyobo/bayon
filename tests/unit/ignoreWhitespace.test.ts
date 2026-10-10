import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { ignoreWhitespaceDiff } from '@bayon/core';
import {
  DEMO_WS_PATH,
  DEMO_WS_STAGED_PATH,
  demoFileDiffFor,
  demoStatus,
} from '../../apps/desktop/src/core/demo';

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
  it('demo ignores inner spacing and trailing spaces while keeping token changes', () => {
    const diff = demoFileDiffFor(DEMO_WS_PATH);
    const all = ignoreWhitespaceDiff(diff, true);
    const changes = all.hunks.flatMap((hunk) =>
      hunk.lines.filter((line) => line.kind !== 'context').map((line) => line.content),
    );
    expect(changes).not.toContain('  const result = format(ready, true);');
    expect(changes).not.toContain('  log(result);   ');
    expect(changes).toContain("  return 'ready';");
  });

  it('matches whitespace-normalized punctuation lines across a multi-line block', () => {
    const diff = file([
      { kind: 'deletion', oldLineNo: 1, newLineNo: null, content: '  {' },
      { kind: 'deletion', oldLineNo: 2, newLineNo: null, content: '    }' },
      { kind: 'addition', oldLineNo: null, newLineNo: 1, content: '{' },
      { kind: 'addition', oldLineNo: null, newLineNo: 2, content: '}' },
    ]);
    expect(ignoreWhitespaceDiff(diff, true).hunks).toHaveLength(0);
  });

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
    expect(next.hunks[0].lines.map((l) => l.content)).toEqual(['foo', 'alpha', 'beta']);
    expect(next.additions).toBe(1);
    expect(next.deletions).toBe(1);
  });

  it('distinguishes exact comparison from ignored whitespace and preserves added blank lines', () => {
    const input = file([
      { kind: 'deletion', oldLineNo: 1, newLineNo: null, content: '  foo(a, b);  ' },
      { kind: 'addition', oldLineNo: null, newLineNo: 1, content: 'foo(a,b);' },
    ]);
    expect(ignoreWhitespaceDiff(input, false).additions).toBe(1);
    expect(ignoreWhitespaceDiff(input, true).hunks).toHaveLength(0);
    expect(ignoreWhitespaceDiff(input, false)).toBe(input);
    const blank = file([{ kind: 'addition', oldLineNo: null, newLineNo: 1, content: '' }]);
    expect(ignoreWhitespaceDiff(blank, true).additions).toBe(1);
    expect(ignoreWhitespaceDiff(blank, false).additions).toBe(1);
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
