import { describe, expect, it } from 'bun:test';
import type { DiffLine, FileDiff } from '@bayon/core';
import { advanceCommentStates, startsInComment } from '@/features/diff/diffShared';

function line(n: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo: n, newLineNo: n, content };
}

function diff(contents: string[]): FileDiff {
  const lines = contents.map((content, i) => line(i + 1, content));
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    hunks: [
      {
        header: '@@',
        oldStart: 1,
        oldLines: lines.length,
        newStart: 1,
        newLines: lines.length,
        lines,
      },
    ],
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

describe('advanceCommentStates', () => {
  it('yields between lines and still carries a block comment', async () => {
    const original = console.log;
    const logged: string[] = [];
    console.log = (...args: unknown[]) => {
      logged.push(String(args[0]));
    };
    try {
      const file = diff(['const a = 1;', '/* open', 'still', '*/', 'const b = 2;']);
      const first = advanceCommentStates(file, 'typescript', null, 0);
      expect(first).toEqual({ changed: true, more: true });
      expect(startsInComment(file.hunks[0]?.lines[2] as DiffLine)).toBe(false);

      let step = first;
      let calls = 1;
      while (step.more) {
        step = advanceCommentStates(file, 'typescript', null, 0);
        calls += 1;
      }
      expect(calls).toBe(file.hunks[0]?.lines.length);
      expect(step).toEqual({ changed: true, more: false });
      expect(startsInComment(file.hunks[0]?.lines[2] as DiffLine)).toBe(true);
      expect(startsInComment(file.hunks[0]?.lines[4] as DiffLine)).toBe(false);
      expect(advanceCommentStates(file, 'typescript', null, 0)).toEqual({
        changed: false,
        more: false,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      const comment = logged.filter((line) => line.includes('highlight.comment'));
      expect(comment).toHaveLength(1);
      expect(comment[0]).toContain('file="a.ts"');
      expect(comment[0]).toContain('slices=5');
      expect(comment[0]).toContain('over_token=0');
    } finally {
      console.log = original;
    }
  });
});
