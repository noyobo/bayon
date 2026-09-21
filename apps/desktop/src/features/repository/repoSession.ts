import type { RepositoryInfo } from '@bayon/core';

/**
 * Repo session side effects that must not live as dynamic-import bodies inside
 * `useRepo` — tabs, tip re-home, Graph rescope. Callers pass the live adapters
 * so tests can substitute without loading the full store graph.
 */
export function attachRepoTab(
  path: string,
  isWorktree: boolean,
  options: { replacePath?: string } | undefined,
  ui: {
    addRepoTab: (path: string) => void;
    replaceRepoTab: (current: string, next: string) => void;
    markWorktreeTab: (path: string, isWorktree: boolean) => void;
  },
): void {
  if (options?.replacePath) {
    ui.replaceRepoTab(options.replacePath, path);
  } else {
    ui.addRepoTab(path);
  }
  ui.markWorktreeTab(path, isWorktree);
}

/** After Tip Frame's first real status: re-home unless the user already picked a commit. */
export function rehomeAfterProvisional(
  info: RepositoryInfo,
  graph: {
    selectedOid: string | null;
    selectHome: () => void;
  },
): void {
  if (graph.selectedOid !== null && graph.selectedOid !== info.headOid) return;
  graph.selectHome();
}

export function rescopeGraphIfCurrent(
  path: string,
  stillCurrent: () => boolean,
  rescopeIfStale: (path: string) => void,
): void {
  if (stillCurrent()) rescopeIfStale(path);
}
