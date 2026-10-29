import { describe, expect, it } from 'bun:test';
import {
  demoBranches,
  demoDeleteBranchLocalAndRemote,
  demoDeleteRemoteBranch,
  demoRemoteHasRef,
} from '../../apps/desktop/src/core/demo';

function local(name: string) {
  return demoBranches.find((branch) => !branch.isRemote && branch.name === name);
}

function remote(name: string) {
  return demoBranches.find((branch) => branch.isRemote && branch.name === name);
}

describe('demo protected remote branch fixture', () => {
  it('reports the protected branch as present on the remote', () => {
    expect(demoRemoteHasRef('origin', 'refs/heads/old-feature')).toBe(true);
    expect(demoRemoteHasRef('origin', 'refs/heads/never-existed')).toBe(false);
  });

  it('refuses the delete with the GitLab protected-branch response', () => {
    expect(() => demoDeleteRemoteBranch('origin', 'old-feature')).toThrow(
      /pre-receive hook declined/,
    );
    expect(() => demoDeleteRemoteBranch('origin', 'old-feature')).toThrow(/protected branches/);
    expect(remote('origin/old-feature')).toBeDefined();
  });

  it('keeps the local branch when the remote refuses a combined delete', () => {
    expect(() => demoDeleteBranchLocalAndRemote('old-feature', 'origin', 'old-feature')).toThrow(
      /pre-receive hook declined/,
    );
    expect(local('old-feature')).toBeDefined();
    expect(remote('origin/old-feature')).toBeDefined();
  });

  it('removes both sides for an unprotected branch', () => {
    const localRow = local('develop');
    const remoteRow = remote('origin/develop');
    expect(localRow).toBeDefined();
    expect(remoteRow).toBeDefined();

    demoDeleteBranchLocalAndRemote('develop', 'origin', 'develop');

    expect(local('develop')).toBeUndefined();
    expect(remote('origin/develop')).toBeUndefined();
    if (localRow) demoBranches.push(localRow);
    if (remoteRow) demoBranches.push(remoteRow);
  });
});
