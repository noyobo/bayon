import { describe, expect, it } from 'bun:test';
import type { BranchInfo } from '@bayon/core';
import { compareBranches, compareBranchNames, pinnedBranchRank } from '@bayon/core';
import { demoBranches, demoBranchesAt } from '../../apps/desktop/src/core/demo';

const BAYON = '/Users/demo/projects/bayon';
const TEMPLE = '/Users/demo/projects/temple-ui';

const branch = (name: string, extra: Partial<BranchInfo> = {}): BranchInfo => ({
  name,
  isHead: extra.isHead ?? false,
  isRemote: extra.isRemote ?? false,
  upstream: null,
  ahead: 0,
  behind: 0,
  targetOid: 'oid',
  targetTime: extra.targetTime ?? 0,
});

/** The picker order: HEAD first, then pinned default, then recency. */
const localOrder = (branches: ReturnType<typeof demoBranchesAt>) =>
  branches
    .filter((b) => !b.isRemote)
    .sort(compareBranches)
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

describe('compareBranches', () => {
  it('puts HEAD first, then pinned, then newest commits, alphabetical as tie-break', () => {
    const sorted = [
      branch('main', { isHead: true, targetTime: 500 }),
      branch('beta', { targetTime: 400 }),
      branch('develop', { targetTime: 300 }),
      branch('wip-old', { targetTime: 300 }),
      branch('ai-dev', { targetTime: 100 }),
    ].sort(compareBranches);
    expect(sorted.map((b) => b.name)).toEqual(['main', 'beta', 'develop', 'wip-old', 'ai-dev']);
  });

  it('keeps pinned main above a newer non-pinned branch', () => {
    const sorted = [branch('beta', { targetTime: 900 }), branch('main')].sort(compareBranches);
    expect(sorted.map((b) => b.name)).toEqual(['main', 'beta']);
  });

  it('orders remotes by recency too (isHead is always false there)', () => {
    const sorted = [
      branch('origin/wip-old', { isRemote: true, targetTime: 100 }),
      branch('origin/ui', { isRemote: true, targetTime: 500 }),
    ].sort(compareBranches);
    expect(sorted.map((b) => b.name)).toEqual(['origin/ui', 'origin/wip-old']);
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

  it('has ai-dev as the alphabetically first but temporally last local', () => {
    // The cross that distinguishes time order from alphabetical order.
    const aiDev = demoBranches.find((b) => b.name === 'ai-dev');
    expect(aiDev).toBeDefined();
    for (const other of demoBranches.filter((b) => !b.isRemote && b.name !== 'ai-dev')) {
      expect('ai-dev'.localeCompare(other.name)).toBeLessThan(0);
      expect(aiDev!.targetTime).toBeLessThan(other.targetTime);
    }
  });

  it('pins main after a non-pinned HEAD (cross: HEAD first, then default)', () => {
    // temple-ui checks out beta: old code put ai-dev second, new code pins main.
    expect(demoBranchesAt(TEMPLE).find((b) => b.name === 'beta')?.isHead).toBe(true);
    const order = localOrder(demoBranchesAt(TEMPLE));
    expect(order[0]).toBe('beta');
    expect(order[1]).toBe('main');
    expect(order.indexOf('ai-dev')).toBe(order.length - 1);
  });

  it('orders bayon locals by recency after HEAD, oldest alphabetical-first branch last', () => {
    const order = localOrder(demoBranchesAt(BAYON));
    expect(order[0]).toBe('main');
    expect(order[order.length - 1]).toBe('ai-dev');
  });
});
