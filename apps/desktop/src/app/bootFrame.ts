import type { CommitInfo, RecentRepository, RepositoryInfo } from '@angkorgit/core';
import { seedGraphTip } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

/** Rust `initialization_script` payload. Absent in the browser demo. */
export type AngkorBoot = {
  path: string;
  recents: RecentRepository[];
  info: RepositoryInfo;
  tip: CommitInfo | null;
  dirty: boolean | null;
  /** Tabs Rust used to pick `path`. Seeds zustand so fallback open agrees. */
  tabs?: string[] | null;
};

declare global {
  interface Window {
    __ANGKOR_BOOT__?: AngkorBoot | null;
  }
}

/**
 * Paint the real Graph from the host tip before any IPC. The stamp is tip
 * identity (ADR-0020): path policy already ran in Rust `boot_stamp`. Missing
 * tip or a corrupt path/info pair waits for the normal open.
 */
export function hydrateTipFrame(): 'tip' | 'empty' {
  const boot = window.__ANGKOR_BOOT__;
  if (!boot?.tip || !boot.path || boot.info?.path !== boot.path) return 'empty';

  const path = boot.path;
  const current = useRepo.getState();
  if (current.provisional && current.repo?.path === path) return 'tip';

  if (boot.tabs && boot.tabs.length > 0) {
    useUi.setState({ repoTabs: boot.tabs });
  }

  const tip: CommitInfo = { ...boot.tip, isHead: true };
  // Stamp dirty is usually null (full status would delay show), so stay provisionally
  // dirty until the first real status. `seedGraphTip` reads that to pick its subject —
  // the layout rule lives there, not here (ADR-0025). No FileStatus invented; WipRow
  // still waits on ipc.status.
  const knownClean = boot.dirty === false;
  useRepo.setState({
    repo: boot.info,
    recents: boot.recents ?? [],
    provisional: true,
    provisionalDirty: !knownClean,
    opening: null,
  });
  seedGraphTip(path, tip);
  return 'tip';
}
