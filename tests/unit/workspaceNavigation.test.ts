import { describe, expect, it } from 'bun:test';
import {
  focusableRegions,
  graphHasWipRow,
  graphShowsWip,
  resolveHistoryRestoreOid,
} from '../../apps/desktop/src/features/ui/workspaceNavigation';

describe('workspaceNavigation predicates', () => {
  it('Graph shows WIP in Standard, never in Preview', () => {
    expect(graphShowsWip('standard')).toBe(true);
    expect(graphShowsWip('preview')).toBe(false);
  });

  it('Preview Changes omits Graph from focus regions', () => {
    expect(focusableRegions('preview', 'changes')).not.toContain('graph');
    expect(focusableRegions('preview', 'history')).toContain('graph');
    expect(focusableRegions('standard', 'changes')).toContain('graph');
  });

  it('MultiDiff omits Inspector from focus regions in both layouts', () => {
    expect(focusableRegions('preview', 'history', true)).not.toContain('inspector');
    expect(focusableRegions('preview', 'history', true)).toContain('graph');
    expect(focusableRegions('preview', 'history')).toContain('inspector');
    expect(focusableRegions('standard', 'history', true)).not.toContain('inspector');
    expect(focusableRegions('standard', 'changes', true)).not.toContain('inspector');
    expect(focusableRegions('standard', 'history')).toContain('inspector');
  });

  it('paints the WIP row only in Standard, and only when dirty (#135)', () => {
    expect(graphHasWipRow('standard', true)).toBe(true);
    expect(graphHasWipRow('standard', false)).toBe(false);
    expect(graphHasWipRow('preview', true)).toBe(false);
    expect(graphHasWipRow('preview', false)).toBe(false);
  });

  it('skips parked History oid that left the graph (amend / rebase / drop)', () => {
    expect(resolveHistoryRestoreOid(null, ['aaa'])).toBeNull();
    expect(resolveHistoryRestoreOid('aaa', ['aaa', 'bbb'])).toBe('aaa');
    expect(resolveHistoryRestoreOid('gone', ['aaa', 'bbb'])).toBeNull();
  });
});
