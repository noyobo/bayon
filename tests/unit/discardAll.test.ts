import { describe, expect, it } from 'bun:test';
import { performDiscardAll } from '../../apps/desktop/src/features/repository/operations';

describe('discard all changes', () => {
  it('restores staged changes before discarding the working tree', async () => {
    const calls: string[] = [];
    const remaining = await performDiscardAll(true, {
      discardStagedAll: async () => {
        calls.push('staged');
        return ['submodule'];
      },
      discardAll: async () => {
        calls.push('worktree');
        return ['submodule', 'other'];
      },
    });

    expect(calls).toEqual(['staged', 'worktree']);
    expect(remaining).toEqual(['submodule', 'other']);
  });

  it('skips the staged reset when there are no staged changes', async () => {
    let stagedCalled = false;
    await performDiscardAll(false, {
      discardStagedAll: async () => {
        stagedCalled = true;
        return [];
      },
      discardAll: async () => [],
    });
    expect(stagedCalled).toBe(false);
  });
});
