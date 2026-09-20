import { describe, expect, it } from 'bun:test';
import type { BranchInfo } from '@angkorgit/core';
import {
  dismissBootShell,
  logFirstPaint,
  resetFirstPaint,
} from '../../apps/desktop/src/app/bootTheme';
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

  it('does not re-read the info repo_open just returned', async () => {
    const real = ipc.repoInfo;
    let calls = 0;
    ipc.repoInfo = (path: string) => {
      calls += 1;
      return real(path);
    };
    try {
      useRepo.setState({ repo: await real('/repos/demo'), status: null });
      calls = 0;
      await useRepo.getState().refresh('head');
      expect(calls).toBe(0);
      await useRepo.getState().refresh();
      expect(calls).toBe(1);
    } finally {
      ipc.repoInfo = real;
      useRepo.getState().close();
    }
  });

  it('lets the unpushed markers ride with the ref lists', async () => {
    useRepo.setState({
      repo: await ipc.repoInfo('/repos/demo'),
      unpushedOids: ['pending'],
      branches: [],
    });
    const branches = pendingBranches();
    try {
      await useRepo.getState().refresh('head');
      expect(useRepo.getState().unpushedOids).toEqual(['pending']);

      branches.land([]);
      await flush();
      expect(useRepo.getState().unpushedOids).not.toEqual(['pending']);
    } finally {
      branches.restore();
      useRepo.getState().close();
    }
  });

  it('hands over from the boot shell once, and times it once', async () => {
    document.body.innerHTML = '<div id="boot-shell"></div>';
    // Another test file may already have spent the once-only paint log.
    resetFirstPaint();
    const original = console.log;
    const lines: string[] = [];
    console.log = (...args: unknown[]) => {
      lines.push(String(args[0]));
    };
    try {
      logFirstPaint('/repo');
      dismissBootShell('/repo');
      await flush();
      expect(document.getElementById('boot-shell')).toBeNull();
      expect(lines.filter((line) => line.includes('startup.paint'))).toHaveLength(1);
    } finally {
      console.log = original;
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
