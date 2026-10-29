import type { BranchInfo } from './types';

const PINNED_BRANCH_NAMES = new Set(['main', 'master']);

/**
 * Pin rank for branch pickers: `main` / `master` (including remote forms like
 * `origin/main`, matched on the last path segment) rank before every other
 * branch so the default is always the first non-HEAD row.
 */
export function pinnedBranchRank(name: string): number {
  const base = name.slice(name.lastIndexOf('/') + 1);
  return PINNED_BRANCH_NAMES.has(base) ? 0 : 1;
}

/** Locale-aware name compare that keeps pinned branches first. */
export function compareBranchNames(a: string, b: string): number {
  const rank = pinnedBranchRank(a) - pinnedBranchRank(b);
  return rank !== 0 ? rank : a.localeCompare(b);
}

/**
 * Full picker order: HEAD first, then the pinned defaults, then branches by
 * last commit time (newest first) so stale topic branches sink, with the
 * locale name order as the tie-break. Works for remotes too, whose `isHead`
 * is always false.
 */
export function compareBranches(a: BranchInfo, b: BranchInfo): number {
  return (
    Number(b.isHead) - Number(a.isHead) ||
    pinnedBranchRank(a.name) - pinnedBranchRank(b.name) ||
    b.targetTime - a.targetTime ||
    compareBranchNames(a.name, b.name)
  );
}
