import { describe, expect, it } from 'bun:test';
import { resolveDiffView } from '../../apps/desktop/src/features/diff/model/diffLayout';

describe('automatic diff layout', () => {
  it('adapts to the pane, not the window, while explicit choices stay fixed', () => {
    expect(resolveDiffView('auto', 560)).toBe('inline');
    expect(resolveDiffView('auto', 899)).toBe('inline');
    expect(resolveDiffView('auto', 900)).toBe('split');
    expect(resolveDiffView('auto', 1100)).toBe('split');
    expect(resolveDiffView('split', 560)).toBe('split');
    expect(resolveDiffView('inline', 1100)).toBe('inline');
    expect(resolveDiffView('auto', 0)).toBe('inline');
  });
});
