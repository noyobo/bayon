import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(
  join(__dirname, '../../apps/desktop/src/features/graph/WipRow.tsx'),
  'utf8',
);

describe('WipRow', () => {
  it('stays a single compact row', () => {
    expect(src).toContain('// WIP');
    expect(src).toContain('truncate');
    expect(src).not.toContain('View changes');
  });

  it('truncates the uncommitted-count label', () => {
    expect(src).toContain('uncommitted file change');
    expect(src).toContain('min-w-0 flex-1 truncate');
  });

  it('focuses the commit box from a nested button', () => {
    expect(src).toContain('role="row"');
    expect(src).toContain('Focus commit message');
    expect(src).toContain('stopPropagation');
    expect(src).toContain('focusCommitSummary');
    expect(src).not.toContain('role="button"');
  });

  it('puts the pencil on the graph node', () => {
    expect(src).toContain('<Pencil');
    expect(src.indexOf('<Pencil')).toBeLessThan(src.indexOf('// WIP'));
    expect(src).toContain('NODE_RADIUS');
    expect(src).toContain('NODE_RING');
    expect(src).toContain('ROW_HEIGHT');
    expect(src).toContain('headLane');
    expect(src).toContain('data-graph-wrap');
    expect(src).toContain('contentInsetFor(headLane, laneWidth)');
  });

  it('puts the focus-message control after WIP', () => {
    expect(src.indexOf('// WIP')).toBeLessThan(src.indexOf('{focusMessageButton}'));
  });

  it('uses the shared frosted sticky plate', () => {
    expect(src).toContain('stickyGlassClass');
    expect(src).toContain("from '@/components/StickyListHeader'");
  });

  it('shows count badges as icons with Hint labels', () => {
    expect(src).toContain('WipCountBadge');
    expect(src).toContain('<AlertTriangle');
    expect(src).toContain('<CircleCheck');
    expect(src).toContain('<FileDiff');
    expect(src).toContain('noun="conflicted"');
    expect(src).toContain('noun="staged"');
    expect(src).toContain('noun="modified"');
    expect(src).toContain('<Hint label={label}');
    expect(src).not.toContain('{counts.conflicted} conflicted');
  });

  it('wraps WIP label after the HEAD lane node', () => {
    expect(src).toContain('data-graph-gutter');
    expect(src).toContain('marginLeft: wrapInset');
    expect(src).toContain('absolute top-0 left-0');
    expect(src).toContain('y1={-1}');
    expect(src).toContain('y2={ROW_HEIGHT + 8}');
  });
});
