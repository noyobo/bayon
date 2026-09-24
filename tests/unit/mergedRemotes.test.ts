import { describe, expect, it } from 'bun:test';
import { deletableMergedRemotes } from '@bayon/core';
import { demoBranches, demoMergedRemoteBranches } from '../../apps/desktop/src/core/demo';

describe('deletableMergedRemotes', () => {
  const names = ['main', 'develop', 'beta', 'HEAD'];

  it('drops the default branch and the current upstream on that remote', () => {
    expect(deletableMergedRemotes(names, 'origin', 'main', 'origin/develop')).toEqual(['beta']);
  });

  it('keeps branches when the current upstream belongs to another remote', () => {
    expect(deletableMergedRemotes(names, 'origin', 'main', 'upstream/main')).toEqual([
      'develop',
      'beta',
    ]);
  });
});

describe('demoMergedRemoteBranches', () => {
  it('lists origin tips contained in origin/main and leaves the unmerged experiment', () => {
    const listed = demoMergedRemoteBranches('origin');
    expect(listed.defaultBranch).toBe('main');
    expect(listed.names).toContain('develop');
    expect(listed.names).toContain('main');
    expect(listed.names).not.toContain('experiment');
    expect(demoBranches.some((branch) => branch.name === 'origin/experiment')).toBe(true);
    expect(
      deletableMergedRemotes(listed.names, 'origin', listed.defaultBranch, 'origin/main'),
    ).toEqual(listed.names.filter((name) => name !== 'main'));
  });

  it('does not include another remote', () => {
    const listed = demoMergedRemoteBranches('upstream');
    expect(listed.defaultBranch).toBe('main');
    expect(listed.names).toEqual(['main']);
  });
});
