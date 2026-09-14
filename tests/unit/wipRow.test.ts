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
    expect(src).toContain('overflow-hidden');
    expect(src).not.toContain('View changes');
    expect(src).not.toContain('uncommitted change');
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
    expect(src).toContain('AVATAR_SIZE');
    expect(src).toContain('NODE_RING');
    expect(src).toContain('ROW_HEIGHT');
  });

  it('uses the shared frosted sticky plate', () => {
    expect(src).toContain('stickyGlassClass');
    expect(src).toContain("from '@/components/StickyListHeader'");
  });
});
