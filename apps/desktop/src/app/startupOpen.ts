import type { RecentRepository } from '@angkorgit/core';
import type { CliRequest } from '@/core/ipc';
import { startupRepositoryPath } from '@/features/repository/store';
import type { ClonePreset } from '@/features/ui/store';

export type StartupOpen =
  | { kind: 'repo'; path: string; opened: Promise<boolean> }
  | { kind: 'welcome' }
  | { kind: 'clone'; preset: ClonePreset };

type Deps = {
  openRepository: (path: string) => Promise<boolean>;
  loadRecents: () => Promise<unknown>;
  cliPendingOpen: () => Promise<CliRequest | null>;
  provisionalPath: () => string | null;
  recents: () => RecentRepository[];
  repoTabs: () => string[];
};

/**
 * Finish-open after Tip Frame. Stamp tip starts open immediately; recents and CLI
 * discovery run in parallel. CLI open wins only when it names a different path.
 */
export async function resolveStartupOpen(deps: Deps): Promise<StartupOpen> {
  const tipPath = deps.provisionalPath();
  const tipOpened = tipPath ? deps.openRepository(tipPath) : null;

  const [, request] = await Promise.all([
    deps.loadRecents().catch(() => undefined),
    deps.cliPendingOpen(),
  ]);

  if (request?.kind === 'clone') {
    return {
      kind: 'clone',
      preset: { url: request.url, into: request.into, branch: request.branch },
    };
  }

  if (request?.kind === 'open') {
    if (tipPath && request.path === tipPath && tipOpened) {
      return { kind: 'repo', path: tipPath, opened: tipOpened };
    }
    return { kind: 'repo', path: request.path, opened: deps.openRepository(request.path) };
  }

  if (tipPath && tipOpened) {
    return { kind: 'repo', path: tipPath, opened: tipOpened };
  }

  const path = startupRepositoryPath(deps.recents(), deps.repoTabs());
  if (!path) return { kind: 'welcome' };
  return { kind: 'repo', path, opened: deps.openRepository(path) };
}
