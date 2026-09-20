import { describe, expect, it } from 'bun:test';
import {
  focusableRegions,
  graphShowsWip,
  hideWorkingCopyChrome,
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

  it('hides Working copy chrome only on Preview with no commit selected', () => {
    expect(hideWorkingCopyChrome('preview', null)).toBe(true);
    expect(hideWorkingCopyChrome('preview', 'abc')).toBe(false);
    expect(hideWorkingCopyChrome('standard', null)).toBe(false);
  });
});
