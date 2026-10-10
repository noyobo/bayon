import { describe, expect, it } from 'bun:test';
import { GRAPH_LANE_COUNT, GraphLayout, laneColorIndex, layoutGraph } from '@bayon/core';
import { demoHistory, resetDemoHistory } from '../../apps/desktop/src/core/demo';

describe('graph lane colors', () => {
  it('visits every palette slot with a wide hue gap between successive colors', () => {
    const slots = Array.from({ length: GRAPH_LANE_COUNT }, (_, i) => laneColorIndex(i));
    expect(slots[0]).toBe(0);
    expect(new Set(slots).size).toBe(GRAPH_LANE_COUNT);
    for (let i = 0; i < slots.length; i++) {
      const distance = Math.abs(slots[i] - slots[(i + 1) % slots.length]);
      const hueGap = Math.min(distance, GRAPH_LANE_COUNT - distance) * 10;
      expect(hueGap).toBeGreaterThanOrEqual(120);
    }
  });

  it('wraps color identities consistently, including negative identities', () => {
    for (let color = -GRAPH_LANE_COUNT; color < GRAPH_LANE_COUNT; color++) {
      const slot = laneColorIndex(color);
      expect(slot).toBeGreaterThanOrEqual(0);
      expect(slot).toBeLessThan(GRAPH_LANE_COUNT);
      expect(laneColorIndex(color + GRAPH_LANE_COUNT)).toBe(slot);
    }
  });

  it('keeps the demo parallel lanes distinct through merges and pagination', () => {
    resetDemoHistory();
    const commits = demoHistory({ skip: 0, limit: 25, refs: [] }).commits;
    const { rows } = layoutGraph(commits, commits[0].oid);
    const beta = rows[9];
    const colors = [beta.node.color, ...beta.passing.map((lane) => lane.color)];
    expect([...colors].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    expect(new Set(colors.map(laneColorIndex))).toEqual(new Set([0, 13, 26, 3]));
    expect(rows[2].node.merges[0].color).toBe(rows[8].node.color);
    expect(rows[10].node.color).toBe(rows[8].node.color);

    const incremental = new GraphLayout(commits[0].oid);
    incremental.add(commits.slice(0, 9));
    const before = incremental.getRows().map((row) => laneColorIndex(row.node.color));
    incremental.add(commits.slice(9));
    expect(
      incremental
        .getRows()
        .slice(0, 9)
        .map((row) => laneColorIndex(row.node.color)),
    ).toEqual(before);
    expect(incremental.getRows()).toEqual(rows);
  });
});
