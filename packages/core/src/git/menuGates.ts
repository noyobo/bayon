import { canFastForwardAheadBehind } from './fastForward';
import { firstParentChainFromHead } from './graphReorder';

type ParentCommit = { oid: string; parents: string[] };

/** Tracked changes block cherry-pick and revert. Untracked files do not (`is_clean`). */
export function trackedWorkingTreeDirty(
  files: ReadonlyArray<{ staged: string | null; unstaged: string | null }>,
): boolean {
  return files.some(
    (file) =>
      (file.staged !== null && file.staged !== 'untracked') ||
      (file.unstaged !== null && file.unstaged !== 'untracked'),
  );
}

/** Merge, rebase, cherry-pick, revert, and bisect all refuse another rewrite. */
export function operationBlocksRewrite(state: string | null | undefined): boolean {
  return state !== 'clean';
}

function mergeOrUnloaded(commits: ReadonlyArray<ParentCommit>, oid: string): boolean {
  const commit = commits.find((item) => item.oid === oid);
  if (!commit) return true;
  return commit.parents.length > 1;
}

/**
 * Cherry-pick. `contained` is null while the engine answer is in flight —
 * unknown stays blocked.
 */
export function cherryPickBlocked(input: {
  oids: readonly string[];
  commits: ReadonlyArray<ParentCommit>;
  contained: ReadonlySet<string> | null;
  operationInProgress: boolean;
  trackedDirty: boolean;
}): boolean {
  if (input.oids.length === 0) return true;
  if (input.operationInProgress || input.trackedDirty) return true;
  if (input.contained === null) return true;
  return input.oids.some((oid) => input.contained?.has(oid) || mergeOrUnloaded(input.commits, oid));
}

/** Revert. HEAD and merge commits are allowed once they are known to be in HEAD. */
export function revertBlocked(input: {
  oid: string;
  contained: ReadonlySet<string> | null;
  operationInProgress: boolean;
  trackedDirty: boolean;
}): boolean {
  if (input.operationInProgress || input.trackedDirty) return true;
  if (input.contained === null) return true;
  return !input.contained.has(input.oid);
}

export type UnstageFromCommitInput = {
  /** The commit the file is listed under. Only the tip can be rewritten. */
  isHead: boolean;
  unpushed: boolean;
  parentCount: number;
  /** `CommitFileInfo.status`. New, deleted and renamed are not supported yet. */
  status: string;
  trackedDirty: boolean;
  operationInProgress: boolean;
};

export type UnstageFromCommitGate = { ok: true } | { ok: false; reason: string };

/**
 * Taking a file out of a commit rewrites that commit, so the gate is the same
 * one every rewrite uses plus the tip check: unpushed, one parent, a clean
 * tracked tree, and no operation in progress. Statuses other than a plain
 * modification have no unambiguous "put it back" yet.
 */
export function canUnstageFromCommit(input: UnstageFromCommitInput): UnstageFromCommitGate {
  if (!input.isHead) return { ok: false, reason: 'Only the most recent commit can be changed' };
  if (!input.unpushed)
    return { ok: false, reason: 'This commit is already pushed — revert it instead' };
  if (input.parentCount !== 1)
    return { ok: false, reason: 'Merge commits and the first commit cannot be changed' };
  if (input.status !== 'modified')
    return { ok: false, reason: 'Only a modified file can be taken out of a commit' };
  if (input.trackedDirty) return { ok: false, reason: 'Commit or stash your changes first' };
  if (input.operationInProgress)
    return { ok: false, reason: 'Finish or abort the operation in progress first' };
  return { ok: true };
}

export function resetBlocked(
  mode: 'soft' | 'mixed' | 'hard',
  targetIsHead: boolean,
  trackedDirty: boolean,
): boolean {
  if (!targetIsHead) return false;
  if (mode === 'hard') return !trackedDirty;
  return true;
}

/** Already detached at this commit. Detaching the branch tip stays available. */
export function checkoutDetachedBlocked(targetIsHead: boolean, isDetached: boolean): boolean {
  return targetIsHead && isDetached;
}

/**
 * Squash needs a contiguous first-parent slice. Drop only needs every oid on
 * that chain and in the unpushed set.
 */
export function rewriteSelectionBlocked(input: {
  oids: readonly string[];
  commits: ReadonlyArray<ParentCommit>;
  headOid: string;
  unpushed: ReadonlySet<string>;
  contiguous: boolean;
}): boolean {
  if (input.oids.length < 2) return true;
  if (!input.headOid) return true;
  if (input.oids.some((oid) => !input.unpushed.has(oid))) return true;
  const chain = firstParentChainFromHead(input.commits, input.headOid);
  const indexes = input.oids.map((oid) => chain.indexOf(oid));
  if (indexes.some((index) => index < 0)) return true;
  if (!input.contiguous) return false;
  const min = Math.min(...indexes);
  const max = Math.max(...indexes);
  return max - min !== input.oids.length - 1;
}

/** Parent of the oldest selected commit on the first-parent chain. */
export function rewriteBaseOid(
  oids: readonly string[],
  commits: ReadonlyArray<ParentCommit>,
  headOid: string,
): string | null {
  if (!headOid) return null;
  const chain = firstParentChainFromHead(commits, headOid);
  let oldest = -1;
  for (const oid of oids) {
    const index = chain.indexOf(oid);
    if (index > oldest) oldest = index;
  }
  if (oldest < 0) return null;
  const onChain = chain[oldest + 1];
  if (onChain) return onChain;
  return commits.find((commit) => commit.oid === chain[oldest])?.parents[0] ?? null;
}

/** Graph order is newest-first. Cherry-pick applies oldest first. */
export function cherryPickOrder(
  oids: readonly string[],
  commits: ReadonlyArray<{ oid: string }>,
): string[] {
  const index = new Map(commits.map((commit, at) => [commit.oid, at]));
  return [...oids].sort((a, b) => {
    const ia = index.get(a);
    const ib = index.get(b);
    if (ia === undefined && ib === undefined) return 0;
    if (ia === undefined) return 1;
    if (ib === undefined) return -1;
    return ib - ia;
  });
}

export type AheadBehind = { headUnique: number; sourceUnique: number };

export function refCheckoutBlocked(isCurrentBranch: boolean): boolean {
  return isCurrentBranch;
}

/** Up to date (neither side is ahead), or another operation is in progress. */
export function refMergeBlocked(
  relation: AheadBehind | null,
  operationInProgress: boolean,
): boolean {
  if (operationInProgress || relation === null) return true;
  return relation.headUnique === 0 && relation.sourceUnique === 0;
}

export function refFastForwardBlocked(relation: AheadBehind | null): boolean {
  if (relation === null) return true;
  return !canFastForwardAheadBehind(relation.headUnique, relation.sourceUnique);
}

/** Only a real divergence can be rebased onto. Already-based and up-to-date cannot. */
export function refRebaseBlocked(
  relation: AheadBehind | null,
  operationInProgress: boolean,
): boolean {
  if (operationInProgress || relation === null) return true;
  return !(relation.headUnique > 0 && relation.sourceUnique > 0);
}

export function refPullBlocked(upstream: string | null | undefined, behind: number): boolean {
  return !upstream || behind === 0;
}

/** No upstream stays enabled — the first push sets it. */
export function refPushBlocked(upstream: string | null | undefined, ahead: number): boolean {
  return Boolean(upstream) && ahead === 0;
}
