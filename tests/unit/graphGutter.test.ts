import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CommitInfo, layoutGraph } from '@angkorgit/core';
import {
  contentInsetFor,
  contentInsetForRow,
  GUTTER_BASE,
  GUTTER_GAP,
  GUTTER_MAX_WIDTH,
  gutterWidthFor,
  LANE_WIDTH,
  LANE_WIDTH_MIN,
  laneColor,
  laneWidthFor,
  laneX,
  NODE_HOVER_SCALE,
  NODE_RADIUS,
} from '../../apps/desktop/src/features/graph/GraphRow';

const sig = { name: 'Test', email: 't@example.com', time: 0 };

function commit(oid: string, parents: string[]): CommitInfo {
  return {
    oid,
    shortOid: oid.slice(0, 8),
    summary: `commit ${oid}`,
    body: '',
    author: sig,
    committer: sig,
    parents,
    refs: [],
    isHead: false,
  };
}

describe('graph gutter sizing', () => {
  it('keeps the gutter under GUTTER_MAX_WIDTH on busy histories', () => {
    const maxLane = 11;
    const laneWidth = laneWidthFor(maxLane);
    expect(laneWidth).toBe(LANE_WIDTH_MIN);
    expect(gutterWidthFor(maxLane, laneWidth)).toBeLessThanOrEqual(GUTTER_MAX_WIDTH);
  });

  it('uses the preferred lane pitch when history is quiet', () => {
    expect(laneWidthFor(0)).toBe(LANE_WIDTH);
    expect(gutterWidthFor(0, LANE_WIDTH)).toBe(GUTTER_BASE + LANE_WIDTH);
  });

  it('defaults history to the auto scope and wires store rows into CommitGraph', () => {
    const store = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/store.ts'),
      'utf8',
    );
    const graph = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    expect(store).toContain('scope: AUTO_SCOPE');
    expect(store).toContain('refs: historyRefs(scope)');
    expect(graph).toContain('useGraph((s) => s.rows)');
    expect(graph).toContain('useGraph((s) => s.maxLane)');
    expect(graph).toContain('contentInsetFor');
    expect(graph).not.toContain('flatGraphRows');
  });
});

describe('contentInsetFor (Cursor wrap)', () => {
  it('leaves room past the node including hover scale', () => {
    expect(contentInsetFor(0)).toBe(laneX(0) + NODE_RADIUS * NODE_HOVER_SCALE + GUTTER_GAP);
    expect(contentInsetFor(2)).toBeGreaterThan(contentInsetFor(0));
  });

  it('clears merge and passing lanes on a mocked topology so text is not covered', () => {
    const { rows, maxLane } = layoutGraph([
      commit('merge', ['main', 'feat']),
      commit('feat', ['base']),
      commit('main', ['base']),
      commit('base', []),
    ]);
    expect(maxLane).toBeGreaterThanOrEqual(1);

    const laneWidth = laneWidthFor(maxLane);
    const fullGutter = gutterWidthFor(maxLane, laneWidth);
    const byOid = Object.fromEntries(rows.map((r) => [r.node.oid, r]));

    const mergeInset = contentInsetForRow(byOid.merge, laneWidth);
    const nodeOnly = contentInsetFor(byOid.merge.node.lane, laneWidth);
    // Merge opens a side lane — inset must reach at least that far
    expect(mergeInset).toBeGreaterThanOrEqual(nodeOnly);

    const featInset = contentInsetForRow(byOid.feat, laneWidth);
    const mainInset = contentInsetForRow(byOid.main, laneWidth);
    expect(featInset).toBeGreaterThanOrEqual(mainInset);

    for (const row of rows) {
      const inset = contentInsetForRow(row, laneWidth);
      expect(inset).toBeLessThanOrEqual(fullGutter + NODE_RADIUS * NODE_HOVER_SCALE);
      let right = row.node.lane;
      for (const p of row.passing) right = Math.max(right, p.lane);
      for (const m of row.node.merges) right = Math.max(right, m.lane);
      for (const c of row.node.closing) right = Math.max(right, c.lane);
      expect(inset).toBe(contentInsetFor(right, laneWidth));
    }
  });

  it('CommitRow and WipRow use absolute gutter + per-lane wrap inset', () => {
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    const wip = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/WipRow.tsx'),
      'utf8',
    );
    expect(row).toContain('data-graph-wrap');
    expect(row).toContain('contentInsetForRow(row, laneWidth)');
    expect(row).toContain('marginLeft: wrapInset');
    expect(row).toContain('absolute top-0 left-0');
    expect(row).toContain('group-hover/graph:scale-[1.55]');
    expect(row).toContain('Y0 = -1');
    expect(row).toContain('<Avatar');
    expect(row).toContain("graphAuthorMode) === 'avatar'");
    expect(row).toContain("'bg-primary/10'");
    expect(row).toContain('hover:bg-surface-raised');
    expect(wip).toContain('data-graph-wrap');
    expect(wip).toContain('y1={-1}');
    expect(wip).toContain('y2={ROW_HEIGHT + 8}');
    expect(wip).toContain('overflow-visible');
    expect(wip).toContain('marginLeft: wrapInset');
    expect(row).toContain('linkWip');
    expect(row).toContain('data-graph-wip-link');
  });

  it('paints end-of-row ref chips in their lane color', () => {
    expect(laneColor(3)).toBe('hsl(var(--graph-3))');
    expect(laneColor(13, 0.15)).toBe('hsl(var(--graph-3) / 0.15)');
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(row).toContain('borderColor: laneColor(color)');
    expect(row).toContain("color: 'hsl(var(--background))'"); // remote filled stays readable
    expect(row).not.toContain('border-success bg-success');
    expect(row).not.toContain('REF_COL_WIDTH');
  });
});
