import type { CommitInfo, RecentRepository, RepositoryInfo } from '@angkorgit/core';
import { seedGraphTip } from '@/features/graph/store';
import { startupRepositoryPath, useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

/** Rust `initialization_script` payload. Absent in the browser demo. */
export type AngkorBoot = {
  path: string;
  recents: RecentRepository[];
  info: RepositoryInfo;
  tip: CommitInfo | null;
  dirty: boolean | null;
};

declare global {
  interface Window {
    __ANGKOR_BOOT__?: AngkorBoot | null;
  }
}

/**
 * Paint the real Graph from the host's HEAD tip before any IPC. Returns `empty`
 * when the stamp is missing, has no commit, or is not the repository the
 * persisted tabs would open — those cases wait for the normal open.
 */
export function hydrateTipFrame(): 'tip' | 'empty' {
  const boot = window.__ANGKOR_BOOT__;
  if (!boot?.tip) return 'empty';

  const path = startupRepositoryPath(boot.recents ?? [], useUi.getState().repoTabs);
  if (!path || path !== boot.path || boot.info?.path !== path) return 'empty';

  const current = useRepo.getState();
  if (current.provisional && current.repo?.path === path) return 'tip';

  const tip: CommitInfo = { ...boot.tip, isHead: true };
  useRepo.setState({
    repo: boot.info,
    recents: boot.recents,
    provisional: true,
    provisionalDirty: boot.dirty === true,
    opening: null,
  });
  // Dirty → WIP selected (oid null), matching selectHome. Clean → the tip row.
  seedGraphTip(path, tip, boot.dirty === true ? null : tip.oid);
  return 'tip';
}
