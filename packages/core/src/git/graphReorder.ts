import type { RebaseTodoEntry } from './types';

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
 * After dragging `fromOids` onto `toOid` in a newest-first Graph list, build the
 * Interactive rebase preset: `orderOids` oldest-first (dialog top = oldest).
 * `placement` says which side of `toOid` the dragged block lands on.
 */
export function planGraphReorder(
  commits: ReadonlyArray<{ oid: string; parents: string[] }>,
  headOid: string,
  fromOids: readonly string[],
  toOid: string,
  placement: 'before' | 'after' = 'before',
): GraphReorderPlan {
  const chain = firstParentChainFromHead(commits, headOid);
  const moving = new Set(fromOids);
  if (moving.size === 0 || moving.has(toOid)) {
    return { ok: false, reason: 'unchanged' };
  }
  const chainSet = new Set(chain);
  if ([...moving].some((oid) => !chainSet.has(oid)) || !chainSet.has(toOid)) {
    return {
      ok: false,
      reason: 'Only commits on the current branch first-parent chain can be reordered',
    };
  }

  const rest = chain.filter((oid) => !moving.has(oid));
  const block = chain.filter((oid) => moving.has(oid));
  const target = rest.indexOf(toOid);
  // Removing the dragged block shifts a downward landing up; an upward landing
  // addresses the target in place.
  const insertAt = placement === 'after' ? target + 1 : target;
  const next = [...rest.slice(0, insertAt), ...block, ...rest.slice(insertAt)];
  return planFromChainOrders(commits, chain, next);
}

/**
 * Rebase todo for folding `draggedOids` into `targetOid`, oldest-first. The
 * target keeps its slot; dragged commits replay into it oldest-first.
 */
export function planSquashTodo(
  newestFirst: ReadonlyArray<{ oid: string }>,
  targetOid: string,
  draggedOids: readonly string[],
): RebaseTodoEntry[] | null {
  const dragged = new Set(draggedOids);
  if (dragged.size === 0 || dragged.has(targetOid)) return null;
  const present = new Set(newestFirst.map((c) => c.oid));
  if (draggedOids.some((oid) => !present.has(oid))) return null;
  const kept = [...newestFirst].reverse().filter((c) => !dragged.has(c.oid));
  const targetIdx = kept.findIndex((c) => c.oid === targetOid);
  if (targetIdx < 0) return null;
  const newestIdx = new Map(newestFirst.map((c, i) => [c.oid, i]));
  const squashes = [...dragged]
    .sort((a, b) => newestIdx.get(b)! - newestIdx.get(a)!)
    .map((oid) => ({ oid, action: 'squash' as const }));
  return [
    ...kept.slice(0, targetIdx + 1).map((c) => ({ oid: c.oid, action: 'pick' as const })),
    ...squashes,
    ...kept.slice(targetIdx + 1).map((c) => ({ oid: c.oid, action: 'pick' as const })),
  ];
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
