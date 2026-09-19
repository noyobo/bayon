import { describe, expect, it } from 'bun:test';
import {
  focusableRegions,
  graphShowsWip,
  hideWorkingCopyChrome,
} from '../../apps/desktop/src/features/ui/workspaceNavigation';

describe('workspaceNavigation predicates', () => {
  it('Graph shows WIP except in Desktop layout', () => {
    expect(graphShowsWip('standard')).toBe(true);
    expect(graphShowsWip('preview')).toBe(true);
    expect(graphShowsWip('desktop')).toBe(false);
  });

  it('Desktop Changes omits Graph from focus regions', () => {
    expect(focusableRegions('desktop', 'changes')).not.toContain('graph');
    expect(focusableRegions('desktop', 'history')).toContain('graph');
    expect(focusableRegions('standard', 'changes')).toContain('graph');
  });

  it('hides Working copy chrome only on Desktop with no commit selected', () => {
    expect(hideWorkingCopyChrome('desktop', null)).toBe(true);
    expect(hideWorkingCopyChrome('desktop', 'abc')).toBe(false);
    expect(hideWorkingCopyChrome('standard', null)).toBe(false);
  });
});
