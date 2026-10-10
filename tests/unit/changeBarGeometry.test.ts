import { describe, expect, it } from 'bun:test';
import type { DiffLine } from '@bayon/core';
import { demoFileDiff } from '@/core/demo';
import { changeBarBlocks } from '@/features/diff/layout/changeBar';
import { wrappedFlatRowHeight } from '@/features/diff/layout/diffMeasure';
import { materializeRows } from '@/features/diff/layout/diffVirtual';
import { splitConnectors } from '@/features/diff/layout/legacy/splitConnectors';
import { type FlatRow, flattenInlineDiff, flattenSplitDiff } from '@/features/diff/model/flatDiff';
import { expansionRows } from '@/features/diff/model/textDiffExpansion';

function line(kind: DiffLine['kind'], content = 'value'): DiffLine {
  return {
    kind,
    content,
    oldLineNo: kind === 'addition' ? null : 1,
    newLineNo: kind === 'deletion' ? null : 1,
  };
}

describe('change bar geometry', () => {
  it('counts both actions in headers and expand gaps before later inline and split changes', () => {
    const chrome: FlatRow[] = [
      { kind: 'header', header: '@@', hunkIndex: 0, buttons: ['down', 'up'] },
      { kind: 'expand', hunkIndex: 1, buttons: ['down', 'up'], hidden: 40 },
      { kind: 'header', header: '@@', hunkIndex: 1 },
    ];
    const inline: FlatRow[] = [
      chrome[0]!,
      { kind: 'line', line: line('context'), pair: null, hunkIndex: 0, lineIndex: 0 },
      { kind: 'line', line: line('addition'), pair: null, hunkIndex: 0, lineIndex: 1 },
      chrome[1]!,
      chrome[2]!,
      { kind: 'line', line: line('context'), pair: null, hunkIndex: 1, lineIndex: 0 },
      { kind: 'line', line: line('deletion'), pair: null, hunkIndex: 1, lineIndex: 1 },
    ];
    const expected = [
      { start: 60, end: 80, hunkIndex: 0 },
      { start: 160, end: 180, hunkIndex: 1 },
    ];
    expect(changeBarBlocks(inline, 'inline')).toEqual(expected);
    const split = inline
      .map((row) =>
        row.kind === 'line'
          ? {
              kind: 'pair' as const,
              hunkIndex: row.hunkIndex,
              left: row.line.kind === 'addition' ? null : row.line,
              right: row.line.kind === 'deletion' ? null : row.line,
            }
          : row,
      )
      .filter((row) => row.kind !== 'line');
    expect(changeBarBlocks(split, 'split')).toEqual(expected);
    const connectors = splitConnectors(split);
    expect(connectors[0]?.rightStart).toBe(60);
    expect(connectors[1]?.leftStart).toBe(160);
  });

  it('keeps demo change bars on changed rows after successive two-action hunk headers', () => {
    const chrome = { gaps: expansionRows(demoFileDiff, null), eof: false };
    const rows = flattenSplitDiff(demoFileDiff, chrome);
    expect(
      rows.filter((row) => row.kind === 'header' && row.buttons?.length === 2).length,
    ).toBeGreaterThan(1);
    const items = materializeRows(rows);
    for (const block of changeBarBlocks(rows, 'split')) {
      const item = items.find((item) => item.start === block.start);
      expect(item).toBeDefined();
      const row = rows[item!.index];
      expect(row?.kind).toBe('pair');
      if (row?.kind === 'pair') {
        expect(row.left?.kind === 'deletion' || row.right?.kind === 'addition').toBe(true);
        expect(row.hunkIndex).toBe(block.hunkIndex);
      }
    }
    const inline = flattenInlineDiff(demoFileDiff, chrome);
    for (const wrap of [false, true]) {
      const heightOf = (row: object) => wrappedFlatRowHeight(row as FlatRow, wrap ? 100 : 10000);
      const blocks = changeBarBlocks(inline, 'inline', heightOf);
      let y = 0;
      const changedStarts = new Set<number>();
      for (const row of inline) {
        if (row.kind === 'line' && row.line.kind !== 'context') changedStarts.add(y);
        y += heightOf(row);
      }
      expect(blocks.every((block) => changedStarts.has(block.start))).toBe(true);
    }
  });
});
