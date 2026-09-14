import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import { changeBlocks } from '../../apps/desktop/src/features/diff/DiffMinimap';

function add(newLineNo: number, content: string): DiffLine {
  return { kind: 'addition', oldLineNo: null, newLineNo, content };
}

function ctx(oldLineNo: number, newLineNo: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo, newLineNo, content };
}

function hunk(lines: DiffLine[]): DiffHunk {
  return {
    header: '@@ -1,1 +1,1 @@',
    oldStart: 1,
    oldLines: 1,
    newStart: 1,
    newLines: 1,
    lines,
  };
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

describe('changeBlocks', () => {
  it('records the hunk each change belongs to', () => {
    const blocks = changeBlocks(
      file([
        hunk([ctx(1, 1, 'a'), add(2, 'b'), ctx(2, 3, 'c')]),
        hunk([ctx(10, 11, 'd'), add(12, 'e')]),
      ]),
      'inline',
    );
    expect(blocks).toHaveLength(2);
    expect(blocks[0].hunkIndex).toBe(0);
    expect(blocks[1].hunkIndex).toBe(1);
  });
});
