import { ipc } from '@/core/ipc';
import { useUi } from '@/features/ui/store';
import { countChangedFiles, useRepoTabStatus } from './repoTabStatus';
import { createRepoTabStatusMonitor } from './repoTabStatusMonitor';
import { useRepo } from './store';

export const REPO_TAB_POLL_MS = 5000;

export function startRepoTabStatus(): () => void {
  const { publish, retain } = useRepoTabStatus.getState();
  const monitor = createRepoTabStatusMonitor({
    activePath: () => useRepo.getState().repo?.path ?? null,
    readStatus: (path) => ipc.status(path),
    publish,
  });
  const refresh = () => {
    if (document.visibilityState !== 'hidden') void monitor.refresh();
  };
  const syncTabs = () => {
    const paths = useUi.getState().repoTabs;
    monitor.setPaths(paths);
    retain(paths);
  };
  const syncActive = () => {
    const { repo, status } = useRepo.getState();
    if (repo) monitor.invalidate(repo.path);
    if (repo && status && useUi.getState().repoTabs.includes(repo.path)) {
      publish(repo.path, countChangedFiles(status.files));
    }
  };
  syncTabs();
  syncActive();
  const stopTabs = useUi.subscribe((state, previous) => {
    if (state.repoTabs === previous.repoTabs) return;
    syncTabs();
    syncActive();
    refresh();
  });
  const stopRepo = useRepo.subscribe((state, previous) => {
    if (state.status !== previous.status || state.repo?.path !== previous.repo?.path) syncActive();
    if (state.repo?.path !== previous.repo?.path) refresh();
  });
  refresh();
  const timer = window.setInterval(refresh, REPO_TAB_POLL_MS);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    monitor.dispose();
    stopTabs();
    stopRepo();
    window.clearInterval(timer);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
    retain([]);
  };
}
