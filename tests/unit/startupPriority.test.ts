import { describe, expect, it } from 'bun:test';
import type { BranchInfo } from '@angkorgit/core';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { useRepo } from '../../apps/desktop/src/features/repository/store';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Replace `ipc.branches` with a promise the test lands by hand. */
function pendingBranches() {
  const real = ipc.branches;
  let land: (list: BranchInfo[]) => void = () => {};
  ipc.branches = () =>
    new Promise<BranchInfo[]>((resolve) => {
      land = resolve;
    });
  return {
    land: (list: BranchInfo[]) => land(list),
    restore: () => {
      ipc.branches = real;
    },
  };
}

describe('startup refresh priority', () => {
  it("refresh('head') settles on HEAD and status, not on the ref lists", async () => {
    useRepo.setState({ repo: await ipc.repoInfo('/repos/demo'), status: null, branches: [] });
    const branches = pendingBranches();
    try {
      await useRepo.getState().refresh('head');
      expect(useRepo.getState().status).not.toBeNull();
      expect(useRepo.getState().branches).toEqual([]);

      branches.land([
        { name: 'main', isRemote: false, isHead: true, targetOid: 'a'.repeat(40) } as BranchInfo,
      ]);
      await flush();
      expect(useRepo.getState().branches).toHaveLength(1);
    } finally {
      branches.restore();
      useRepo.getState().close();
    }
  });

  it('a full refresh still waits for the ref lists', async () => {
    useRepo.setState({ repo: await ipc.repoInfo('/repos/demo'), status: null, branches: [] });
    const branches = pendingBranches();
    let settled = false;
    try {
      const done = useRepo
        .getState()
        .refresh()
        .then(() => {
          settled = true;
        });
      await flush();
      expect(settled).toBe(false);

      branches.land([]);
      await done;
      expect(settled).toBe(true);
    } finally {
      branches.restore();
      useRepo.getState().close();
    }
  });
});
