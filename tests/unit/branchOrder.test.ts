import { describe, expect, it } from 'bun:test';
import { compareBranchNames, pinnedBranchRank } from '@bayon/core';
import { demoBranches, demoBranchesAt } from '../../apps/desktop/src/core/demo';

const BAYON = '/Users/demo/projects/bayon';
const TEMPLE = '/Users/demo/projects/temple-ui';

/** The picker order: HEAD first, then pinned default, then alphabetical. */
const localOrder = (branches: ReturnType<typeof demoBranchesAt>) =>
  branches
    .filter((b) => !b.isRemote)
    .sort((a, b) => Number(b.isHead) - Number(a.isHead) || compareBranchNames(a.name, b.name))
    .map((b) => b.name);

describe('pinnedBranchRank', () => {
  it('pins main, master and their remote forms', () => {
    expect(pinnedBranchRank('main')).toBe(0);
    expect(pinnedBranchRank('master')).toBe(0);
    expect(pinnedBranchRank('origin/main')).toBe(0);
    expect(pinnedBranchRank('upstream/master')).toBe(0);
  });

  it('ranks every other branch after the pinned ones', () => {
    expect(pinnedBranchRank('develop')).toBe(1);
    expect(pinnedBranchRank('origin/beta')).toBe(1);
    expect(pinnedBranchRank('feature/lanes')).toBe(1);
  });
});

describe('compareBranchNames', () => {
  it('sorts pinned branches before alphabetically earlier names', () => {
    expect(['ai-dev', 'main', 'beta'].sort(compareBranchNames)).toEqual(['main', 'ai-dev', 'beta']);
    expect(['origin/beta', 'origin/main'].sort(compareBranchNames)).toEqual([
      'origin/main',
      'origin/beta',
    ]);
  });

  it('keeps locale order within the same rank (main before master)', () => {
    expect(['master', 'main'].sort(compareBranchNames)).toEqual(['main', 'master']);
  });
});

describe('demo fixture shape', () => {
  it('has a local that sorts before main and a remote main, so the pin is visible', () => {
    const locals = demoBranches.filter((b) => !b.isRemote).map((b) => b.name);
    expect(locals).toContain('main');
    expect(locals).toContain('ai-dev');
    expect('ai-dev'.localeCompare('main')).toBeLessThan(0);
    expect(demoBranches.some((b) => b.name === 'origin/main')).toBe(true);
    expect(demoBranches.some((b) => b.name === 'origin/beta')).toBe(true);
  });

  it('pins main after a non-pinned HEAD (cross: HEAD first, then default)', () => {
    // temple-ui checks out beta: old code put ai-dev second, new code pins main.
    expect(demoBranchesAt(TEMPLE).find((b) => b.name === 'beta')?.isHead).toBe(true);
    const order = localOrder(demoBranchesAt(TEMPLE));
    expect(order[0]).toBe('beta');
    expect(order[1]).toBe('main');
    expect(order.indexOf('ai-dev')).toBeGreaterThan(1);
  });

  it('keeps HEAD-first on bayon where main is already HEAD', () => {
    expect(localOrder(demoBranchesAt(BAYON))[0]).toBe('main');
  });
});
