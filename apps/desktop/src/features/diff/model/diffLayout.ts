import type { FileDiff } from '@bayon/core';
import type { DiffViewMode, DiffViewPreference } from '@/features/ui/store';

export const AUTO_SPLIT_MIN_WIDTH = 900;

/** An added or deleted file has one populated side, so columns compare nothing. */
export function isOneSidedDiff(diff: Pick<FileDiff, 'status'> | null | undefined): boolean {
  return diff?.status === 'new' || diff?.status === 'deleted';
}

export function resolveDiffView(
  preference: DiffViewPreference,
  width: number,
  oneSided = false,
): DiffViewMode {
  if (preference !== 'auto') return preference;
  if (oneSided) return 'inline';
  return width >= AUTO_SPLIT_MIN_WIDTH ? 'split' : 'inline';
}
