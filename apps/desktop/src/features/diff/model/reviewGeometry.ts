import type { FileDiff } from '@bayon/core';
import type { DiffViewMode } from '@/features/ui/store';
import { changeRegions } from './flatDiff';

const offsets = new WeakMap<FileDiff, Map<DiffViewMode, number[]>>();

/** Navigation can inspect an unloaded section without mounting its painter. */
export function reviewChangeOffsets(diff: FileDiff, view: DiffViewMode): number[] {
  const views = offsets.get(diff) ?? new Map<DiffViewMode, number[]>();
  let result = views.get(view);
  if (!result) {
    result = changeRegions(diff, view).map((change) => change.startPx);
    views.set(view, result);
    offsets.set(diff, views);
  }
  return result;
}
