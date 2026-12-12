import { planGraphReorder } from './graphReorder';
import type { RebaseTodoEntry } from './types';

type DropCommit = { oid: string; parents: string[] };

export type ReorderDropPlacement = 'before' | 'after' | 'squash';

export type ReorderDropPlan =
  | { kind: 'unchanged' }
  | { kind: 'refuse'; reason: string }
  | { kind: 'squash'; baseOid: string; targetOid: string; draggedOids: string[] }
  | { kind: 'reorder'; baseOid: string; todo: RebaseTodoEntry[] };

/**
 * Resolve a drag release against the history and refs that exist at that
 * moment. `published` is true once any remote-tracking ref exists; every
 * commit the rewrite touches must then be in `unpushedOids`.
 */
export function planReorderDrop(input: {
  commits: ReadonlyArray<DropCommit>;
  headOid: string;
  draggedOids: readonly string[];
  targetOid: string;
  placement: ReorderDropPlacement;
  published: boolean;
  unpushedOids: readonly string[];
}): ReorderDropPlan {
  const { commits, headOid, draggedOids, targetOid, placement } = input;
  if (input.published) {
    const unpushed = new Set(input.unpushedOids);
    if ([...draggedOids, targetOid].some((oid) => !unpushed.has(oid))) {
      return { kind: 'refuse', reason: 'Only unpushed commits can be reordered or squashed' };
    }
  }

  if (placement === 'squash') {
    const indices = [...draggedOids, targetOid].map((oid) =>
      commits.findIndex((commit) => commit.oid === oid),
    );
    if (indices.some((index) => index < 0)) {
      return { kind: 'refuse', reason: 'A selected commit is no longer in the loaded history' };
    }
    const baseOid = commits[Math.max(...indices)].parents[0];
    if (!baseOid) return { kind: 'refuse', reason: 'Cannot squash from the root commit' };
    return { kind: 'squash', baseOid, targetOid, draggedOids: [...draggedOids] };
  }

  const plan = planGraphReorder(commits, headOid, draggedOids, targetOid, placement);
  if (!plan.ok) {
    return plan.reason === 'unchanged'
      ? { kind: 'unchanged' }
      : { kind: 'refuse', reason: plan.reason };
  }
  return {
    kind: 'reorder',
    baseOid: plan.baseOid,
    todo: plan.orderOids.map((oid) => ({ oid, action: 'pick' as const })),
  };
}
