/** Newest-first first-parent walk from HEAD, stopping before a merge or a missing commit. */
export function firstParentChainFromHead(
  commits: ReadonlyArray<{ oid: string; parents: string[] }>,
  headOid: string,
): string[] {
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  const chain: string[] = [];
  let oid: string | undefined = headOid;
  while (oid) {
    const commit = byOid.get(oid);
    if (!commit) break;
    if (commit.parents.length > 1) break;
    chain.push(oid);
    oid = commit.parents[0];
  }
  return chain;
}

export type GraphReorderPlan =
  | { ok: true; baseOid: string; orderOids: string[] }
  | { ok: false; reason: string };

/**
 * After dragging `fromOid` onto `toOid` in a newest-first Graph list, build the
 * Interactive rebase preset: `orderOids` oldest-first (dialog top = oldest).
 */
export function planGraphReorder(
  commits: ReadonlyArray<{ oid: string; parents: string[] }>,
  headOid: string,
  fromOid: string,
  toOid: string,
): GraphReorderPlan {
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  const chain = firstParentChainFromHead(commits, headOid);
  const from = chain.indexOf(fromOid);
  const to = chain.indexOf(toOid);
  if (from < 0 || to < 0) {
    return {
      ok: false,
      reason: 'Only commits on the current branch first-parent chain can be reordered',
    };
  }
  if (from === to) {
    return { ok: false, reason: 'unchanged' };
  }

  const next = [...chain];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  const endIdx = Math.max(from, to);
  const range = next.slice(0, endIdx + 1);
  const original = chain.slice(0, endIdx + 1);
  if (range.every((oid, i) => oid === original[i])) {
    return { ok: false, reason: 'unchanged' };
  }

  // Same commit set before/after; base is the first-parent below that set.
  const baseOid = byOid.get(original[original.length - 1])?.parents[0];
  if (!baseOid) {
    return { ok: false, reason: 'Cannot reorder from the root commit' };
  }

  return { ok: true, baseOid, orderOids: [...range].reverse() };
}
