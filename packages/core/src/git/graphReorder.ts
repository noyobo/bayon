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

/**
 * Paint a live chain order onto the loaded commit list: chain slots keep their
 * places, filled in `chainOrder` sequence; non-chain commits stay put.
 */
export function paintChainOrder<T extends { oid: string }>(
  commits: ReadonlyArray<T>,
  chainOrder: readonly string[],
): T[] {
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  const chainSet = new Set(chainOrder);
  let i = 0;
  return commits.map((c) => {
    if (!chainSet.has(c.oid)) return c;
    const next = byOid.get(chainOrder[i++]);
    return next ?? c;
  });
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
  return planFromChainOrders(commits, chain, next);
}

/** Build a rebase plan from an already-permuted newest-first chain. */
export function planGraphReorderOrder(
  commits: ReadonlyArray<{ oid: string; parents: string[] }>,
  headOid: string,
  newChainNewestFirst: readonly string[],
): GraphReorderPlan {
  const chain = firstParentChainFromHead(commits, headOid);
  if (chain.length !== newChainNewestFirst.length) {
    return { ok: false, reason: 'Reorder range no longer matches the branch tip' };
  }
  const set = new Set(chain);
  if (newChainNewestFirst.some((oid) => !set.has(oid))) {
    return { ok: false, reason: 'Reorder includes a commit outside the branch tip' };
  }
  return planFromChainOrders(commits, chain, newChainNewestFirst);
}

function planFromChainOrders(
  commits: ReadonlyArray<{ oid: string; parents: string[] }>,
  original: readonly string[],
  next: readonly string[],
): GraphReorderPlan {
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  let endIdx = -1;
  for (let i = 0; i < original.length; i++) {
    if (original[i] !== next[i]) endIdx = i;
  }
  if (endIdx < 0) {
    return { ok: false, reason: 'unchanged' };
  }

  const range = next.slice(0, endIdx + 1);
  const baseOid = byOid.get(original[endIdx])?.parents[0];
  if (!baseOid) {
    return { ok: false, reason: 'Cannot reorder from the root commit' };
  }

  return { ok: true, baseOid, orderOids: [...range].reverse() };
}

/** Entering reorder: keep only first-parent-chain oids; fix primary selection. */
export function filterSelectionToChain(
  selectedOid: string | null,
  selectedOids: readonly string[],
  chainNewestFirst: readonly string[],
): { selectedOid: string | null; selectedOids: string[] } {
  const allowed = new Set(chainNewestFirst);
  const kept = selectedOids.filter((oid) => allowed.has(oid));
  const ordered = chainNewestFirst.filter((oid) => kept.includes(oid));
  const primary = selectedOid && ordered.includes(selectedOid) ? selectedOid : (ordered[0] ?? null);
  return {
    selectedOid: primary,
    selectedOids: primary ? (ordered.length > 0 ? ordered : [primary]) : [],
  };
}

/**
 * Shift-select along the first-parent chain (newest-first). Returns null when
 * the clicked oid is not on the chain.
 */
export function rangeSelectOnChain(
  anchorOid: string | null,
  clickedOid: string,
  chainNewestFirst: readonly string[],
): string[] | null {
  const to = chainNewestFirst.indexOf(clickedOid);
  if (to < 0) return null;
  const from = anchorOid ? chainNewestFirst.indexOf(anchorOid) : -1;
  if (from < 0) return [clickedOid];
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return chainNewestFirst.slice(lo, hi + 1);
}
