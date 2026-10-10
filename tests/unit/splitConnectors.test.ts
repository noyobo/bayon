import { describe, expect, it } from 'bun:test';
import type { DiffLine } from '@bayon/core';
import {
  changeBarBlocks,
  changeBarMark,
} from '../../apps/desktop/src/features/diff/layout/changeBar';
import {
  connectorFills,
  connectorPath,
  connectorsInView,
  pairConnectorKind,
  splitConnectors,
  splitLeads,
} from '../../apps/desktop/src/features/diff/layout/legacy/splitConnectors';
import { LINE_H, type SplitFlatRow } from '../../apps/desktop/src/features/diff/render/VirtualDiff';

const del = (n: number): DiffLine => ({
  kind: 'deletion',
  oldLineNo: n,
  newLineNo: null,
  content: `old ${n}`,
});
const add = (n: number): DiffLine => ({
  kind: 'addition',
  oldLineNo: null,
  newLineNo: n,
  content: `new ${n}`,
});
const ctx = (n: number): DiffLine => ({
  kind: 'context',
  oldLineNo: n,
  newLineNo: n,
  content: `keep ${n}`,
});

const pair = (left: DiffLine | null, right: DiffLine | null): SplitFlatRow => ({
  kind: 'pair',
  left,
  right,
  hunkIndex: 0,
});

describe('splitConnectors', () => {
  it('places hairlines on the replace pinch', () => {
    const rows = [pair(del(1), null), pair(del(2), null), pair(null, add(1)), pair(null, add(2))];
    expect(splitLeads(rows)).toEqual([
      { kind: 'deletion', side: 'new', y: LINE_H * 2 - 1 },
      { kind: 'addition', side: 'old', y: LINE_H * 2 },
    ]);
  });

  it('classifies pair sides', () => {
    expect(pairConnectorKind(pair(del(1), null))).toBe('deletion');
    expect(pairConnectorKind(pair(null, add(1)))).toBe('addition');
    expect(pairConnectorKind(pair(del(1), add(1)))).toBe('change');
    expect(pairConnectorKind(pair(ctx(1), ctx(1)))).toBeNull();
  });

  it('joins adjacent delete+insert into one replace trapezoid', () => {
    const bands = splitConnectors([pair(del(1), null), pair(del(2), null), pair(null, add(1))]);
    expect(bands).toHaveLength(1);
    expect(bands[0]).toEqual({
      kind: 'change',
      leftStart: 0,
      leftEnd: LINE_H * 2,
      rightStart: LINE_H * 2,
      rightEnd: LINE_H * 3,
    });
  });

  it('pinches a pure deletion to a line on the right', () => {
    const bands = splitConnectors([pair(del(1), null), pair(del(2), null)]);
    expect(bands[0]).toEqual({
      kind: 'deletion',
      leftStart: 0,
      leftEnd: LINE_H * 2,
      rightStart: LINE_H * 2,
      rightEnd: LINE_H * 2,
    });
  });

  it('paints a replace as red delete + green add, not one slab', () => {
    const band = splitConnectors([pair(del(1), null), pair(null, add(1))])[0];
    const fills = connectorFills(band);
    expect(fills.map((f) => f.kind)).toEqual(['deletion', 'addition']);
    expect(fills[0].d).not.toEqual(fills[1].d);
  });

  it('fills an aligned 1-1 modification with the same pinches as a replace', () => {
    const band = splitConnectors([pair(del(1), add(1))])[0];
    expect(band).toEqual({
      kind: 'change',
      leftStart: 0,
      leftEnd: LINE_H,
      rightStart: 0,
      rightEnd: LINE_H,
    });
    const fills = connectorFills(band);
    expect(fills.map((f) => f.kind)).toEqual(['deletion', 'addition']);
    expect(fills[0].d).toContain('C ');
    expect(fills[1].d).toContain('C ');
  });

  it('skips context and builds a closed SVG path', () => {
    const bands = splitConnectors([pair(ctx(1), ctx(1)), pair(null, add(2))]);
    expect(bands).toHaveLength(1);
    expect(bands[0].kind).toBe('addition');
    expect(connectorPath(bands[0])).toContain('C ');
    expect(connectorPath(bands[0]).endsWith('Z')).toBe(true);
  });

  it('paints only the taller side of a split gap run', () => {
    expect(
      changeBarBlocks(
        [
          pair(del(1), null),
          pair(del(2), null),
          pair(null, add(1)),
          pair(null, add(2)),
          pair(null, add(3)),
        ],
        'split',
      ),
    ).toEqual([{ start: LINE_H * 2, end: LINE_H * 5, hunkIndex: 0 }]);
    expect(changeBarBlocks([pair(del(1), add(1)), pair(del(2), add(2))], 'split')).toEqual([
      { start: 0, end: LINE_H * 2, hunkIndex: 0 },
    ]);
    expect(changeBarBlocks([pair(ctx(1), ctx(1)), pair(null, add(2))], 'split')).toEqual([
      { start: LINE_H, end: LINE_H * 2, hunkIndex: 0 },
    ]);
    expect(
      changeBarBlocks(
        [
          { ...pair(del(1), null), hunkIndex: 1 },
          { ...pair(null, add(1)), hunkIndex: 2 },
        ],
        'split',
      ),
    ).toEqual([
      { start: 0, end: LINE_H, hunkIndex: 1 },
      { start: LINE_H, end: LINE_H * 2, hunkIndex: 2 },
    ]);
  });

  it('checks the first row of each run, not only the hunk', () => {
    const split = changeBarBlocks(
      [pair(ctx(1), ctx(1)), pair(del(2), null), pair(ctx(3), ctx(3)), pair(null, add(4))],
      'split',
      () => 1,
    );
    expect(changeBarMark(split, 0)).toEqual({ active: false, check: false });
    expect(changeBarMark(split, 1)).toEqual({ active: true, check: true });
    expect(changeBarMark(split, 3)).toEqual({ active: true, check: true });

    const inline = changeBarBlocks(
      [
        { kind: 'line', line: ctx(1), hunkIndex: 0 },
        { kind: 'line', line: del(2), hunkIndex: 0 },
        { kind: 'line', line: ctx(3), hunkIndex: 0 },
        { kind: 'line', line: add(4), hunkIndex: 0 },
      ],
      'inline',
      () => 1,
    );
    expect(inline).toEqual([
      { start: 1, end: 2, hunkIndex: 0 },
      { start: 3, end: 4, hunkIndex: 0 },
    ]);
    expect(changeBarMark(inline, 3).check).toBe(true);
  });

  it('filters bands that miss the virtual window', () => {
    const bands = splitConnectors([pair(del(1), null), pair(null, add(1))]);
    expect(connectorsInView(bands, LINE_H * 2, LINE_H * 4)).toHaveLength(0);
    expect(connectorsInView(bands, 0, LINE_H)).toHaveLength(1);
  });
});
