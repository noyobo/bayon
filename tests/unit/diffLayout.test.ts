import { describe, expect, it } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import {
  DEMO_ARCHITECTURE_PATH,
  DEMO_RENAME_PATH,
  DEMO_UNSTAGED_DELETE_PATH,
  demoFileDiffFor,
} from '../../apps/desktop/src/core/demo';
import {
  isOneSidedDiff,
  resolveDiffView,
} from '../../apps/desktop/src/features/diff/model/diffLayout';

const file = (status: FileDiff['status']) => ({ status });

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

  it('keeps one-sided files inline in automatic mode at any width', () => {
    expect(isOneSidedDiff(file('new'))).toBe(true);
    expect(isOneSidedDiff(file('deleted'))).toBe(true);
    expect(isOneSidedDiff(file('modified'))).toBe(false);
    expect(isOneSidedDiff(file('renamed'))).toBe(false);
    expect(isOneSidedDiff(null)).toBe(false);
    expect(resolveDiffView('auto', 1400, true)).toBe('inline');
    expect(resolveDiffView('auto', 560, true)).toBe('inline');
  });

  it('leaves an explicit choice alone for a one-sided file', () => {
    expect(resolveDiffView('split', 1400, true)).toBe('split');
    expect(resolveDiffView('inline', 1400, true)).toBe('inline');
  });

  it('reaches the rule from the demo fixtures at a width that would split', () => {
    const wide = 1400;
    const auto = (path: string) =>
      resolveDiffView('auto', wide, isOneSidedDiff(demoFileDiffFor(path)));
    expect(auto(DEMO_UNSTAGED_DELETE_PATH)).toBe('inline');
    expect(auto(DEMO_ARCHITECTURE_PATH)).toBe('inline');
    expect(auto(DEMO_RENAME_PATH)).toBe('split');
  });
});
