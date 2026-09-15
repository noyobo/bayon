import type { BranchInfo } from './types';

export type CreateBranchStart =
  | { kind: 'branch'; name: string }
  | { kind: 'commit'; oid: string };

const DEFAULT_BRANCH_CANDIDATES = ['main', 'master'] as const;

/** Local `main` or `master` when present — Desktop's contribution-target fallback. */
export function defaultBranchName(branches: readonly BranchInfo[]): string | null {
  const locals = new Set(branches.filter((b) => !b.isRemote).map((b) => b.name));
  for (const name of DEFAULT_BRANCH_CANDIDATES) {
    if (locals.has(name)) return name;
  }
  return null;
}

/** Where a new branch will point: a chosen commit, else the current branch, else HEAD's commit. */
export function createBranchStart(
  startOid: string | null,
  repo: {
    headBranch: string | null;
    isDetached: boolean;
    headOid: string | null;
  } | null,
): CreateBranchStart | null {
  if (startOid) return { kind: 'commit', oid: startOid };
  if (!repo) return null;
  if (repo.headBranch && !repo.isDetached) return { kind: 'branch', name: repo.headBranch };
  if (repo.headOid) return { kind: 'commit', oid: repo.headOid };
  return null;
}
