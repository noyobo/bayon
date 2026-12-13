import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { RepositoryInfo } from '@bayon/core';
import { demoPushDelay } from '../../apps/desktop/src/core/demo';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { networkOperationLabel } from '../../apps/desktop/src/features/repository/networkOperation';
import { runRepositoryNetworkOperation } from '../../apps/desktop/src/features/repository/operations';
import { useRepo } from '../../apps/desktop/src/features/repository/store';

const repoA = '/repos/push-a';
const repoB = '/repos/push-b';
const info = (path: string): RepositoryInfo => ({
  path,
  name: path.split('/').pop() ?? path,
  headBranch: 'main',
  headOid: 'a'.repeat(40),
  isDetached: false,
  isBare: false,
  isWorktree: false,
  mainPath: null,
  state: 'clean',
});

function pendingOperation(path: string, label = 'Push') {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const done = runRepositoryNetworkOperation(
    path,
    label,
    () =>
      new Promise<void>((yes, no) => {
        resolve = yes;
        reject = no;
      }),
  );
  return { done, resolve, reject };
}

describe('repository busy lifecycle', () => {
  const originalOpen = ipc.openRepository;
  const originalConfig = ipc.configGet;
  const originalState = useRepo.getState();

  beforeEach(() => {
    ipc.openRepository = async (path) => info(path);
    ipc.configGet = async () => null;
    useRepo.setState({ refresh: async () => {}, loadRecents: async () => {} });
    useRepo.getState().close();
  });

  afterEach(() => {
    ipc.openRepository = originalOpen;
    ipc.configGet = originalConfig;
    useRepo.setState(originalState);
  });

  it('does not carry Push into another repository after the original push finishes', async () => {
    await useRepo.getState().open(repoA);
    const push = pendingOperation(repoA);
    try {
      expect(useRepo.getState().busy).toBe('Push');
      await useRepo.getState().open(repoB);
      expect(useRepo.getState().busy).toBeNull();
    } finally {
      push.resolve();
      await push.done;
    }
    expect(useRepo.getState().busy).toBeNull();
    await useRepo.getState().open(repoA);
    expect(useRepo.getState().busy).toBeNull();
  });

  it('clears the closed view and restores only a still-running push on reopen', async () => {
    await useRepo.getState().open(repoA);
    const push = pendingOperation(repoA);
    try {
      useRepo.getState().close();
      expect(useRepo.getState().busy).toBeNull();
      expect(networkOperationLabel(repoA)).toBe('Push');
      await useRepo.getState().open(repoA);
      expect(useRepo.getState().busy).toBe('Push');
    } finally {
      push.resolve();
      await push.done;
    }
    expect(useRepo.getState().busy).toBeNull();
    useRepo.getState().close();
    await useRepo.getState().open(repoA);
    expect(useRepo.getState().busy).toBeNull();
  });

  it('does not clear another repository operation when the first push completes', async () => {
    await useRepo.getState().open(repoA);
    const pushA = pendingOperation(repoA);
    let pushB: ReturnType<typeof pendingOperation> | undefined;
    try {
      await useRepo.getState().open(repoB);
      pushB = pendingOperation(repoB);
      pushA.resolve();
      await pushA.done;
      expect(useRepo.getState().busy).toBe('Push');
      expect(networkOperationLabel(repoB)).toBe('Push');
    } finally {
      pushA.resolve();
      pushB?.resolve();
      await Promise.all([pushA.done, pushB?.done]);
    }
    expect(useRepo.getState().busy).toBeNull();
  });

  it('does not restore a push that finished while its repository was closed', async () => {
    await useRepo.getState().open(repoA);
    const push = pendingOperation(repoA);
    useRepo.getState().close();
    push.resolve();
    await push.done;
    await useRepo.getState().open(repoA);
    expect(useRepo.getState().busy).toBeNull();
    expect(networkOperationLabel(repoA)).toBeNull();
  });

  it('clears a background failure after opening its repository', async () => {
    await useRepo.getState().open(repoB);
    const push = pendingOperation(repoA);
    let failure: Error | null = null;
    try {
      await useRepo.getState().open(repoA);
      expect(useRepo.getState().busy).toBe('Push');
    } finally {
      // Settle the operation by hand: chaining `expect(push.done).rejects` inside
      // the finally never resolves here, and the suite then hangs instead of red.
      push.reject(new Error('offline'));
      failure = await push.done.catch((error: Error) => error);
    }
    expect(failure?.message).toBe('offline');
    expect(useRepo.getState().busy).toBeNull();
    expect(networkOperationLabel(repoA)).toBeNull();
  });

  it('keeps the demo push pending long enough to switch or reopen repositories', () => {
    expect(demoPushDelay('/Users/demo/projects/temple-ui')).toBeGreaterThanOrEqual(5000);
    expect(demoPushDelay('/Users/demo/projects/notes')).toBe(400);
  });
});
