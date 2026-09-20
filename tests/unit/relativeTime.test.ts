import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/components/RelativeTime.tsx'),
  'utf8',
);

describe('RelativeTime', () => {
  it('stays on Inter with tabular-nums (ADR 0010)', () => {
    expect(src).toContain('tabular-nums');
    expect(src).not.toContain('JetBrains');
    expect(src).not.toContain('fontFamily');
  });

  it('keeps the Hint trigger shrink-0 so flex siblings cannot crush the label', () => {
    expect(src).toContain('triggerClassName="shrink-0"');
  });

  it('equal-width Graph column sizes to COMPACT_TIME_WIDTH_SAMPLES', () => {
    expect(src).toContain('COMPACT_TIME_WIDTH_SAMPLES');
    expect(src).toContain('equalWidth');
    expect(src).toContain('inline-grid');
    const graph = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const row = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(graph).toContain('equalDateWidth={false}');
    expect(graph).toContain('laneWidthFor(maxLane)');
    expect(graph).toContain('gutterWidthFor(maxLane, laneWidth)');
    expect(graph).toContain('contentInsetFor');
    expect(row).toContain('equalWidth={equalDateWidth}');
    expect(row).toContain('data-graph-node="commit"');
    expect(row).toContain("data-graph-node={unpushedNode ? 'unpushed' : 'merge'}");
    expect(row).toContain('data-graph-wrap');
    expect(row).toContain('<Avatar');
  });
});
