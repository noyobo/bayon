import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import {
  changeBlocks,
  changeRegionLines,
  changeRegions,
  flatDiffExtent,
  isDiffFullyExpanded,
} from '../../apps/desktop/src/features/diff/model/flatDiff';
import {
  DEFAULT_EXPAND_STEP,
  expansionRows,
} from '../../apps/desktop/src/features/diff/model/textDiffExpansion';

function add(newLineNo: number, content: string): DiffLine {
  return { kind: 'addition', oldLineNo: null, newLineNo, content };
}

function ctx(oldLineNo: number, newLineNo: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo, newLineNo, content };
}

function hunk(lines: DiffLine[], oldStart = 1, newStart = 1): DiffHunk {
  return {
    header: `@@ -${oldStart},${lines.length} +${newStart},${lines.length} @@`,
    oldStart,
    oldLines: lines.length,
    newStart,
    newLines: lines.length,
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
        hunk([ctx(10, 11, 'd'), add(12, 'e')], 10, 11),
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
      hunk([ctx(10, 11, 'e'), add(12, 'f')], 10, 11),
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
    const diff = file([hunk([a, b, c, d]), hunk([ctx(10, 11, 'x'), e], 10, 11)]);
    const first = changeRegionLines(diff, 'inline', 0);
    expect([...first]).toEqual([b, c]);
    expect(first.has(a)).toBe(false);
    expect(first.has(d)).toBe(false);
    const second = changeRegionLines(diff, 'inline', 1);
    expect([...second]).toEqual([e]);
  });

  it('includes stacked expansion controls in change offsets and file extent', () => {
    const gapStart = 1 + 2 + DEFAULT_EXPAND_STEP + 5;
    const diff = file([
      hunk([ctx(1, 1, 'a'), add(2, 'b')], 1, 1),
      hunk([ctx(gapStart, gapStart, 'c'), add(gapStart + 1, 'd')], gapStart, gapStart),
    ]);
    const lineCount = gapStart + 10;
    const chrome = {
      gaps: expansionRows(diff, lineCount),
      eof: isDiffFullyExpanded(diff, lineCount),
    };
    // Two stacked controls make the later hunk header one row taller.
    const without = changeRegions(diff, 'inline', null);
    const withExpand = changeRegions(diff, 'inline', chrome);
    expect(withExpand[0].startPx).toBe(without[0].startPx);
    expect(withExpand[1].startPx).toBe(without[1].startPx + 20);
    // The trailing Expand Down is its own bar, so the painted extent grows.
    expect(flatDiffExtent(diff, 'inline', chrome).totalPx).toBeGreaterThan(
      flatDiffExtent(diff, 'inline', null).totalPx,
    );
  });

  it('classifies a moved run as moved, and a real edit stays add or mixed', () => {
    const body = 'return count;';
    const moved = file([
      hunk([
        ctx(1, 1, 'a'),
        { kind: 'deletion', oldLineNo: 2, newLineNo: null, content: body, moved: true },
        { ...add(2, body), moved: true },
        ctx(3, 3, 'b'),
        add(4, 'const extra = true;'),
      ]),
    ]);
    for (const view of ['inline', 'split'] as const) {
      expect(changeRegions(moved, view).map((region) => region.kind)).toEqual([
        'moved',
        'addition',
      ]);
    }
    const replaced = changeRegions(
      file([
        hunk([{ kind: 'deletion', oldLineNo: 1, newLineNo: null, content: 'old' }, add(1, 'new')]),
      ]),
      'inline',
    );
    expect(replaced.map((region) => region.kind)).toEqual(['mixed']);
  });
});

describe('DiffMinimap chrome', () => {
  it('always owns scroll chrome with a plate thumb on the overview rail', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffMinimap.tsx'),
      'utf8',
    );
    expect(src).toContain("el.classList.add('scrollbar-none')");
    expect(src).toContain('scrollHeight > el.clientHeight');
    expect(src).toContain('relative my-1 ml-0.5 mr-1 flex w-6 shrink-0 cursor-pointer gap-px');
    expect(src).toContain('self-stretch');
    expect(src.indexOf('ref={indicatorRef}')).toBeLessThan(src.indexOf('lane="deletion"'));
    expect(src.indexOf('lane="deletion"')).toBeLessThan(src.indexOf('lane="addition"'));
    expect(src).not.toContain('absolute bottom-3 right-1.5 top-3');
    expect(src).toContain('diff-minimap-mask');
    expect(src).not.toContain('rounded-shape-sm');
    expect(src).not.toContain('shadow-raised');
    expect(src).toContain('bg-accent-10');
    expect(src).toContain('bg-accent-30');
    expect(src).toContain('group-hover:bg-accent-70');
    expect(src).not.toContain('bg-chrome-foreground-28');
    expect(src).toContain('el.clientHeight / el.scrollHeight');
    expect(src).not.toContain('rounded-pill');
    expect(src).not.toContain('min-h-6');
    expect(src).not.toContain('0.08');
    expect(src).not.toContain('bg-surface-overlay');
    expect(src).not.toContain('border-border');
    expect(src).not.toContain('border-l');
    expect(src).not.toContain('ring-1');
    expect(src).toContain('bg-diff-minimap-add');
    expect(src).toContain('bg-diff-minimap-del');
    expect(src).toContain('bg-diff-minimap-move');
    expect(src).not.toContain('diff-minimap-mixed');
    expect(src).not.toContain("addition: 'bg-accent");
    expect(src).not.toContain("deletion: 'bg-accent");
    expect(src).toContain('role="scrollbar"');
    expect(src).toContain('tabIndex={0}');
    expect(src).toContain('activeIndex');
    expect(src).toContain('animate-minimap-tick');
    expect(src).toContain('flatDiffExtentFromRows(rows)');
  });

  it('DiffPanel builds FlatDiff once and shares it with the minimap', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    expect(src).toContain('activeIndex={changeIndex}');
    expect(src).toContain('rows={flatRows}');
    expect(src).toContain('changeBlocksFromRows(flatRows)');
    // One buildFlatDiff per paint — every consumer takes the same rows.
    expect(src.match(/buildFlatDiff\(/g)).toHaveLength(1);
  });

  it('diffSearch reuses the painted rows before flattening itself', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/interaction/diffSearch.tsx'),
      'utf8',
    );
    expect(src).toContain('rows ?? buildFlatDiff(diff, diffView, chrome)');
  });
});
