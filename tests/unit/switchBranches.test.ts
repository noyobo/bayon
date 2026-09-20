import { describe, expect, it } from 'bun:test';
import { type BranchInfo, createBranchStart, defaultBranchName } from '@angkorgit/core';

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

describe('defaultBranchName', () => {
  it('prefers local main over master', () => {
    expect(
      defaultBranchName([
        branch('master', { isHead: true }),
        branch('main'),
        branch('origin/main', { isRemote: true }),
      ]),
    ).toBe('main');
  });

  it('falls back to local master', () => {
    expect(defaultBranchName([branch('master', { isHead: true }), branch('feature')])).toBe(
      'master',
    );
  });

  it('ignores remotes-only main', () => {
    expect(
      defaultBranchName([
        branch('feature', { isHead: true }),
        branch('origin/main', { isRemote: true }),
      ]),
    ).toBeNull();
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
