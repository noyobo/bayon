import type { BranchInfo } from './types';

export interface SwitchBranchGroups {
  recent: BranchInfo[];
  locals: BranchInfo[];
  remotes: BranchInfo[];
}

/** Desktop switcher groups: up to 3 recent checkouts, remaining locals, remotes. */
export function groupSwitchBranches(
  branches: readonly BranchInfo[],
  recentNames: readonly string[],
  head: string | null,
): SwitchBranchGroups {
  const remotes = branches
    .filter((b) => b.isRemote)
    .sort((a, b) => a.name.localeCompare(b.name));
  const localsAll = branches.filter((b) => !b.isRemote);
  const byName = new Map(localsAll.map((b) => [b.name, b]));
  const recent: BranchInfo[] = [];
  const recentSet = new Set<string>();
  for (const name of recentNames) {
    if (name === head || recentSet.has(name)) continue;
    const branch = byName.get(name);
    if (!branch) continue;
    recentSet.add(name);
    recent.push(branch);
  }
  const locals = [
    ...localsAll.filter((b) => b.isHead),
    ...localsAll
      .filter((b) => !b.isHead && !recentSet.has(b.name))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ];
  return { recent, locals, remotes };
}

export type CreateBranchStart =
  | { kind: 'branch'; name: string }
  | { kind: 'commit'; oid: string };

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
