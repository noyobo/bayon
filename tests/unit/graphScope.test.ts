import { describe, expect, it } from 'bun:test';
import type { BranchInfo } from '@bayon/core';
import { autoGraphRefs, graphScopeRefs } from '@bayon/core';
import {
  demoHistory,
  demoHistoryCount,
  demoHistoryPosition,
  resetDemoHistory,
} from '../../apps/desktop/src/core/demo';

function branch(name: string, extra: Partial<BranchInfo> = {}): BranchInfo {
  return {
    name,
    isHead: false,
    isRemote: false,
    upstream: null,
    ahead: 0,
    behind: 0,
    targetOid: `oid-${name}`,
    targetTime: 0,
    ...extra,
  };
}

const onBranch = (name: string) => ({ headBranch: name, isDetached: false });

describe('autoGraphRefs', () => {
  it('walks the current branch, its upstream, and the base branch', () => {
    const refs = autoGraphRefs(onBranch('feature/lanes'), [
      branch('feature/lanes', { isHead: true, isRemote: false, upstream: 'origin/feature/lanes' }),
      branch('main', { isRemote: false, upstream: 'origin/main' }),
      branch('unrelated', { isRemote: false }),
    ]);

    expect(refs).toEqual([
      'refs/heads/feature/lanes',
      'refs/remotes/origin/feature/lanes',
      'refs/remotes/origin/main',
    ]);
  });

  it('skips the upstream when the branch is unpublished', () => {
    const refs = autoGraphRefs(onBranch('feature/lanes'), [
      branch('feature/lanes', { isHead: true, isRemote: false }),
      branch('main', { isRemote: false, upstream: 'origin/main' }),
    ]);

    expect(refs).toEqual(['refs/heads/feature/lanes', 'refs/remotes/origin/main']);
  });

  it('uses the local base when it has no upstream', () => {
    const refs = autoGraphRefs(onBranch('feature/lanes'), [
      branch('feature/lanes', { isHead: true, isRemote: false }),
      branch('master', { isRemote: false }),
    ]);

    expect(refs).toEqual(['refs/heads/feature/lanes', 'refs/heads/master']);
  });

  it('does not repeat the base when it is the current branch', () => {
    const refs = autoGraphRefs(onBranch('main'), [
      branch('main', { isHead: true, isRemote: false, upstream: 'origin/main' }),
    ]);

    expect(refs).toEqual(['refs/heads/main', 'refs/remotes/origin/main']);
  });

  it('walks only the current branch when incoming changes are hidden', () => {
    const refs = autoGraphRefs(
      onBranch('feature/lanes'),
      [
        branch('feature/lanes', {
          isHead: true,
          isRemote: false,
          upstream: 'origin/feature/lanes',
        }),
        branch('main', { isRemote: false, upstream: 'origin/main' }),
        branch('unrelated', { isRemote: false }),
      ],
      { incoming: false },
    );

    expect(refs).toEqual(['refs/heads/feature/lanes']);
  });

  it('walks HEAD when detached or branchless', () => {
    expect(autoGraphRefs({ headBranch: 'main', isDetached: true }, [])).toEqual(['HEAD']);
    expect(autoGraphRefs({ headBranch: null, isDetached: false }, [])).toEqual(['HEAD']);
    expect(autoGraphRefs(null, [])).toEqual(['HEAD']);
  });
});

describe('graphScopeRefs', () => {
  const branches = [branch('main', { isHead: true, isRemote: false, upstream: 'origin/main' })];

  it('sends an empty list for every ref', () => {
    expect(graphScopeRefs({ kind: 'all' }, onBranch('main'), branches)).toEqual([]);
    expect(
      graphScopeRefs({ kind: 'all' }, onBranch('main'), branches, { incoming: false }),
    ).toEqual([]);
  });

  it('sends every picked branch, and ignores incoming', () => {
    const picked = graphScopeRefs(
      { kind: 'refs', names: ['origin/beta', 'feature/lanes'] },
      onBranch('main'),
      branches,
      { incoming: false },
    );
    expect(picked).toEqual(['origin/beta', 'feature/lanes']);
  });

  it('reads a legacy single ref as one picked branch', () => {
    const picked = graphScopeRefs(
      { kind: 'ref', name: 'origin/beta' } as never,
      onBranch('main'),
      branches,
    );
    expect(picked).toEqual(['origin/beta']);
  });

  it('falls through to the auto refs', () => {
    expect(graphScopeRefs({ kind: 'auto' }, onBranch('main'), branches)).toEqual(
      autoGraphRefs(onBranch('main'), branches),
    );
  });
});

const BETA = ['refs/heads/beta'];
const shorthands = (commits: readonly { refs: { shorthand: string }[] }[]) =>
  new Set(commits.flatMap((c) => c.refs.map((r) => r.shorthand)));

describe('demo history honours the scope', () => {
  it('keeps another branch out of a branch that is behind', () => {
    resetDemoHistory();
    // Past the fixture's length: a 60-row window capped both sides and hid the gap.
    const all = demoHistory({ skip: 0, limit: 5000, refs: [] }).commits;
    const scoped = demoHistory({ skip: 0, limit: 5000, refs: BETA }).commits;

    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.length).toBeLessThan(all.length);
    expect(shorthands(scoped).has('beta')).toBe(true);
    expect(shorthands(all).has('main')).toBe(true);
    expect(shorthands(scoped).has('main')).toBe(false);
    expect(shorthands(scoped).has('origin/main')).toBe(false);
  });

  it('indexes positions inside the scoped walk', () => {
    resetDemoHistory();
    const scoped = demoHistory({ skip: 0, limit: 60, refs: BETA }).commits;
    const third = scoped[2]!;

    expect(demoHistoryPosition(third.oid, BETA)).toEqual({ index: 2, oid: third.oid });
    expect(demoHistoryPosition(third.oid, [])?.index).toBeGreaterThan(2);
  });

  it('counts the same walk demoHistory pages', () => {
    resetDemoHistory();
    expect(demoHistoryCount(BETA)).toBe(
      demoHistory({ skip: 0, limit: 5000, refs: BETA }).commits.length,
    );
    expect(demoHistoryCount([])).toBe(
      demoHistory({ skip: 0, limit: 5000, refs: [] }).commits.length,
    );
  });
});
