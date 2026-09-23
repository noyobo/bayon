import { describe, expect, it } from 'bun:test';
import {
  focusableRegions,
  resolveHistoryRestoreOid,
} from '../../apps/desktop/src/features/ui/workspaceNavigation';

describe('workspaceNavigation predicates', () => {
  it('Changes omits Graph from focus regions', () => {
    expect(focusableRegions('changes')).not.toContain('graph');
    expect(focusableRegions('history')).toContain('graph');
    expect(focusableRegions('changes')).toContain('inspector');
    expect(focusableRegions('history')).toContain('inspector');
  });

  it('MultiDiff omits Inspector from focus regions', () => {
    expect(focusableRegions('history', true)).not.toContain('inspector');
    expect(focusableRegions('history', true)).toContain('graph');
    expect(focusableRegions('changes', true)).not.toContain('inspector');
    expect(focusableRegions('changes', true)).not.toContain('graph');
    expect(focusableRegions('history')).toContain('inspector');
  });

  it('skips parked History oid that left the graph (amend / rebase / drop)', () => {
    expect(resolveHistoryRestoreOid(null, ['aaa'])).toBeNull();
    expect(resolveHistoryRestoreOid('aaa', ['aaa', 'bbb'])).toBe('aaa');
    expect(resolveHistoryRestoreOid('gone', ['aaa', 'bbb'])).toBeNull();
  });
});
