import type { CommitInfo, RefInfo } from '../git/types';

export interface BranchContext {
  distance: number;
  refs: RefInfo[];
}

/** Nearest containing branch tips in the loaded graph, following actual parent edges. */
export function nearestBranchContexts(commits: readonly CommitInfo[]): Map<string, BranchContext> {
  const byOid = new Map(commits.map((commit) => [commit.oid, commit]));
  const contexts = new Map<string, BranchContext>();
  const queue: Array<{ oid: string; distance: number; refs: RefInfo[] }> = [];
  for (const commit of commits) {
    const refs = commit.refs.filter(
      (ref) => ref.kind === 'localBranch' || ref.kind === 'remoteBranch',
    );
    if (refs.length > 0) queue.push({ oid: commit.oid, distance: 0, refs });
  }
  for (let i = 0; i < queue.length; i++) {
    const { oid, distance, refs } = queue[i];
    const commit = byOid.get(oid);
    if (!commit) continue;
    const previous = contexts.get(oid);
    if (previous && previous.distance < distance) continue;
    const incoming =
      previous?.distance === distance
        ? refs.filter((ref) => !previous.refs.some((known) => known.name === ref.name))
        : refs;
    if (incoming.length === 0) continue;
    if (previous?.distance === distance) previous.refs.push(...incoming);
    else contexts.set(oid, { distance, refs: [...incoming] });
    for (const parent of commit.parents) {
      if (byOid.has(parent)) queue.push({ oid: parent, distance: distance + 1, refs: incoming });
    }
  }
  return contexts;
}
