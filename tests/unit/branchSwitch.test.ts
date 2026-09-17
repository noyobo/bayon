import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type BranchSwitchOperations,
  canLeaveChangesOnCurrentBranch,
  performBranchCheckout,
} from '../../apps/desktop/src/features/repository/branchSwitch';

function operations(
  checkoutResults: Array<'ok' | 'conflict' | 'error'>,
  calls: string[],
): BranchSwitchOperations {
  return {
    checkout: async () => {
      calls.push('checkout');
      const result = checkoutResults.shift();
      if (result === 'conflict') throw { code: 'conflict' };
      if (result === 'error') throw new Error('checkout failed');
    },
    stash: async (message) => {
      calls.push(`stash:${message}`);
      return 'temporary-stash';
    },
    popStash: async (oid) => {
      calls.push(`pop:${oid}`);
    },
  };
}

describe('branch switching with uncommitted changes', () => {
  it('leaves changes by stashing before checkout', async () => {
    const calls: string[] = [];
    await performBranchCheckout('leave', 'main', 'feature', operations(['ok'], calls));
    expect(calls).toEqual(['stash:Switch branch: leave changes on main', 'checkout']);
  });

  it('brings non-conflicting changes without creating a stash', async () => {
    const calls: string[] = [];
    await performBranchCheckout('bring', 'main', 'feature', operations(['ok'], calls));
    expect(calls).toEqual(['checkout']);
  });

  it('uses a temporary stash when safe checkout would overwrite changes', async () => {
    const calls: string[] = [];
    await performBranchCheckout('bring', 'main', 'feature', operations(['conflict', 'ok'], calls));
    expect(calls).toEqual([
      'checkout',
      'stash:Switch branch: bring changes to feature',
      'checkout',
      'pop:temporary-stash',
    ]);
  });

  it('restores the stash when checkout still fails', async () => {
    const calls: string[] = [];
    const ops = operations(['conflict', 'conflict'], calls);
    await expect(performBranchCheckout('bring', 'main', 'feature', ops)).rejects.toEqual({
      code: 'conflict',
    });
    expect(calls).toEqual([
      'checkout',
      'stash:Switch branch: bring changes to feature',
      'checkout',
      'pop:temporary-stash',
    ]);
  });

  it('does not stash for checkout failures unrelated to local changes', async () => {
    const calls: string[] = [];
    await expect(
      performBranchCheckout('bring', 'main', 'feature', operations(['error'], calls)),
    ).rejects.toThrow('checkout failed');
    expect(calls).toEqual(['checkout']);
  });

  it('only offers leave for an attached existing branch', () => {
    expect(canLeaveChangesOnCurrentBranch({ headBranch: 'main', isDetached: false })).toBe(true);
    expect(canLeaveChangesOnCurrentBranch({ headBranch: null, isDetached: true })).toBe(false);
    expect(canLeaveChangesOnCurrentBranch({ headBranch: null, isDetached: false })).toBe(false);
  });

  it('routes pull request checkout through the same policy and respects worktrees', () => {
    const source = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/components/SwitchBranchPanel.tsx'),
      'utf8',
    );
    expect(source).toContain('heldBy.get(spec.localBranch)');
    expect(source).toContain('checkoutBranchWithChanges(path, spec.localBranch');
  });
});
