import { describe, expect, it } from 'bun:test';
import { pickRemote, pushSetsUpstream } from '../../packages/core/src/git/remotes';

const remotes = [{ name: 'backup' }, { name: 'origin' }, { name: 'upstream' }];

describe('default network remote', () => {
  it('prefers the branch upstream, including branch names with slashes', () => {
    expect(pickRemote(remotes, 'upstream/feature/topic')).toBe(remotes[2]);
  });

  it('prefers origin over list order when tracking is absent or unavailable', () => {
    expect(pickRemote(remotes, null)).toBe(remotes[1]);
    expect(pickRemote(remotes, 'deleted/main')).toBe(remotes[1]);
  });

  it('falls back to the first remote and handles an empty list', () => {
    expect(pickRemote([remotes[0]], null)).toBe(remotes[0]);
    expect(pickRemote([], null)).toBeNull();
  });
});

describe('push tracking', () => {
  it('establishes tracking only for an unpublished branch', () => {
    expect(pushSetsUpstream(null)).toBe(true);
    expect(pushSetsUpstream(undefined)).toBe(true);
    expect(pushSetsUpstream('origin/main')).toBe(false);
    expect(pushSetsUpstream('upstream/different-name')).toBe(false);
  });
});
