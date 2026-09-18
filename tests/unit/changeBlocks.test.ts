import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import {
  changeBlocks,
  changeRegionLines,
  changeRegions,
} from '../../apps/desktop/src/features/diff/DiffMinimap';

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

  it('shares region order with N/P changeBlocks', () => {
    const diff = file([
      hunk([ctx(1, 1, 'a'), add(2, 'b'), add(3, 'c'), ctx(2, 4, 'd')]),
      hunk([ctx(10, 11, 'e'), add(12, 'f')]),
    ]);
    const regions = changeRegions(diff, 'inline');
    const blocks = changeBlocks(diff, 'inline');
    expect(regions).toHaveLength(blocks.length);
    expect(regions.map((r) => r.hunkIndex)).toEqual(blocks.map((b) => b.hunkIndex));
  });

  it('changeRegionLines returns only the contiguous change lines', () => {
    const a = ctx(1, 1, 'a');
    const b = add(2, 'b');
    const c = add(3, 'c');
    const d = ctx(2, 4, 'd');
    const e = add(12, 'e');
    const diff = file([hunk([a, b, c, d]), hunk([ctx(10, 11, 'x'), e])]);
    const first = changeRegionLines(diff, 'inline', 0);
    expect([...first]).toEqual([b, c]);
    expect(first.has(a)).toBe(false);
    expect(first.has(d)).toBe(false);
    const second = changeRegionLines(diff, 'inline', 1);
    expect([...second]).toEqual([e]);
  });
});

describe('DiffMinimap chrome', () => {
  it('always owns scroll chrome with a borderless macOS overlay thumb', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffMinimap.tsx'),
      'utf8',
    );
    expect(src).toContain("el.classList.add('scrollbar-none')");
    expect(src).toContain('scrollHeight > el.clientHeight');
    expect(src).toContain('absolute bottom-3 right-1.5 top-3');
    expect(src).toContain('rounded-full');
    expect(src).toContain('bg-foreground/15');
    expect(src).toContain('group-hover:bg-foreground/28');
    expect(src).not.toContain('border-l');
    expect(src).not.toContain('ring-1');
    expect(src).toContain('bg-diff-add/80');
    expect(src).toContain('bg-diff-del/80');
    expect(src).toContain('role="scrollbar"');
    expect(src).toContain('tabIndex={0}');
    expect(src).toContain('activeIndex');
    expect(src).toContain('animate-minimap-tick');
  });

  it('DiffPanel passes changeIndex into the minimap', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    expect(src).toContain('activeIndex={changeIndex}');
  });
});
