import { describe, expect, it } from 'bun:test';
import {
  type BranchSwitchOperations,
  performBranchCheckout,
} from '../../apps/desktop/src/features/repository/branchSwitch';

function operations(
  checkoutResults: Array<'ok' | 'conflict'>,
  calls: string[],
): BranchSwitchOperations {
  return {
    checkout: async () => {
      calls.push('checkout');
      if (checkoutResults.shift() === 'conflict') throw { code: 'conflict' };
    },
    stash: async (message) => {
      calls.push(`stash:${message}`);
    },
    popStash: async () => {
      calls.push('pop');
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
      'pop',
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
      'pop',
    ]);
  });
});
