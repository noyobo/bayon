import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import type { RepositoryInfo } from '@bayon/core';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useNav } from '../../apps/desktop/src/app/nav';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { useRepo } from '../../apps/desktop/src/features/repository/store';
import { useUi } from '../../apps/desktop/src/features/ui/store';
import { useMissingRepoTabs } from '../../apps/desktop/src/features/ui/useMissingRepoTabs';

const repoState = useRepo.getState();
const uiState = useUi.getState();
const navState = useNav.getState();
let restoreSpies = () => {};

afterEach(() => {
  cleanup();
  restoreSpies();
  useRepo.setState(repoState);
  useUi.setState(uiState);
  useNav.setState(navState);
});

function setup(flags: boolean[]) {
  const exists = spyOn(ipc, 'pathsExist').mockResolvedValue(flags);
  restoreSpies = () => {
    exists.mockRestore();
  };
  return { exists };
}

function repository(path: string): RepositoryInfo {
  return {
    path,
    name: path.split('/').pop() ?? path,
    headBranch: 'main',
    headOid: 'a'.repeat(40),
    isDetached: false,
    isBare: false,
    state: 'clean',
    isWorktree: false,
    mainPath: null,
  };
}

describe('missing tab reconciliation', () => {
  it('cleans saved tabs and their pins and worktree flags on the welcome page', async () => {
    const { exists } = setup([true]);
    exists.mockResolvedValueOnce([false, true, false]);
    useRepo.setState({ repo: null });
    useNav.setState({ page: '/welcome' });
    useUi.setState({
      repoTabs: ['/repos/first', '/repos/keep', '/repos/last'],
      pinnedTabs: ['/repos/first'],
      worktreeTabs: ['/repos/last'],
    });
    renderHook(() => useMissingRepoTabs());
    await waitFor(() => expect(useUi.getState().repoTabs).toEqual(['/repos/keep']));
    expect(useUi.getState().pinnedTabs).toEqual([]);
    expect(useUi.getState().worktreeTabs).toEqual([]);
  });

  it('closes a missing active repository and returns to the welcome page', async () => {
    setup([false]);
    useNav.setState({ page: '/repo' });
    useUi.setState({ repoTabs: ['/repos/gone'] });
    useRepo.setState({
      repo: repository('/repos/gone'),
    });
    renderHook(() => useMissingRepoTabs());
    await waitFor(() => expect(useRepo.getState().repo).toBeNull());
    expect(useUi.getState().repoTabs).toEqual([]);
    expect(useNav.getState().page).toBe('/welcome');
  });

  it('activates a surviving tab after the active folder disappears', async () => {
    const { exists } = setup([true]);
    exists.mockResolvedValueOnce([false, true]);
    const open = spyOn(useRepo.getState(), 'open').mockImplementation(async (path) => {
      const repo = repository(path);
      useRepo.setState({ repo });
      return repo;
    });
    const restoreExistence = restoreSpies;
    restoreSpies = () => {
      open.mockRestore();
      restoreExistence();
    };
    useNav.setState({ page: '/repo' });
    useUi.setState({ repoTabs: ['/repos/gone', '/repos/keep'] });
    useRepo.setState({ repo: repository('/repos/gone') });
    renderHook(() => useMissingRepoTabs());
    await waitFor(() => expect(useRepo.getState().repo?.path).toBe('/repos/keep'));
    expect(open).toHaveBeenCalledWith('/repos/keep');
    expect(useUi.getState().repoTabs).toEqual(['/repos/keep']);
    expect(useNav.getState().page).toBe('/repo');
  });

  it('rechecks unchanged tabs when the window regains focus', async () => {
    const { exists } = setup([true]);
    useRepo.setState({ repo: null });
    useUi.setState({ repoTabs: ['/repos/later'] });
    renderHook(() => useMissingRepoTabs());
    await waitFor(() => expect(exists).toHaveBeenCalledTimes(1));
    exists.mockResolvedValue([false]);
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(useUi.getState().repoTabs).toEqual([]));
  });

  it('ignores a check that completes after its owner unmounts', async () => {
    const { exists } = setup([]);
    let resolve!: (flags: boolean[]) => void;
    exists.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    useRepo.setState({ repo: null });
    useUi.setState({ repoTabs: ['/repos/keep'] });
    const view = renderHook(() => useMissingRepoTabs());
    view.unmount();
    await act(async () => resolve([false]));
    expect(useUi.getState().repoTabs).toEqual(['/repos/keep']);
  });
});
