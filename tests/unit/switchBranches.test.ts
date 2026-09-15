import { describe, expect, it } from 'bun:test';
import { type BranchInfo, createBranchStart, groupSwitchBranches } from '@angkorgit/core';

const branch = (name: string, extra: Partial<BranchInfo> = {}): BranchInfo => ({
  name,
  isHead: extra.isHead ?? false,
  isRemote: extra.isRemote ?? false,
  upstream: extra.upstream ?? null,
  ahead: extra.ahead ?? 0,
  behind: extra.behind ?? 0,
  targetOid: extra.targetOid ?? 'oid',
  targetTime: extra.targetTime ?? 0,
});

describe('groupSwitchBranches', () => {
  const main = branch('main', { isHead: true });
  const develop = branch('develop');
  const beta = branch('beta');
  const feature = branch('feature/diff');
  const originMain = branch('origin/main', { isRemote: true });

  it('pins current in Local and Recent without overlap', () => {
    const groups = groupSwitchBranches(
      [main, develop, beta, feature, originMain],
      ['develop', 'beta', 'main'],
      'main',
    );
    expect(groups.recent.map((b) => b.name)).toEqual(['develop', 'beta']);
    expect(groups.locals.map((b) => b.name)).toEqual(['main', 'feature/diff']);
    expect(groups.remotes.map((b) => b.name)).toEqual(['origin/main']);
  });

  it('drops names that are gone or duplicated', () => {
    const groups = groupSwitchBranches([main, develop], ['gone', 'develop', 'develop'], 'main');
    expect(groups.recent.map((b) => b.name)).toEqual(['develop']);
    expect(groups.locals.map((b) => b.name)).toEqual(['main']);
  });

  it('omits Recent when the reflog is empty', () => {
    const groups = groupSwitchBranches([main, develop], [], 'main');
    expect(groups.recent).toEqual([]);
    expect(groups.locals.map((b) => b.name)).toEqual(['main', 'develop']);
  });
});

describe('createBranchStart', () => {
  const repo = { headBranch: 'main', isDetached: false, headOid: 'aaaaaaaa' };

  it('uses the current branch, not HEAD jargon', () => {
    expect(createBranchStart(null, repo)).toEqual({ kind: 'branch', name: 'main' });
  });

  it('uses the chosen commit when creating from the graph', () => {
    expect(createBranchStart('bbbbbbbbcccc', repo)).toEqual({
      kind: 'commit',
      oid: 'bbbbbbbbcccc',
    });
  });

  it('falls back to the current commit when detached', () => {
    expect(
      createBranchStart(null, { headBranch: 'main', isDetached: true, headOid: 'aaaaaaaa' }),
    ).toEqual({ kind: 'commit', oid: 'aaaaaaaa' });
  });
});
