import { isOneSidedDiff } from '@bayon/core';
import type { DiffViewMode, DiffViewPreference } from '@/features/ui/store';

export const AUTO_SPLIT_MIN_WIDTH = 900;

// Layout, word diff and the options menu all ask the same question.
export { isOneSidedDiff };

export function resolveDiffView(
  preference: DiffViewPreference,
  width: number,
  oneSided = false,
): DiffViewMode {
  if (preference !== 'auto') return preference;
  if (oneSided) return 'inline';
  return width >= AUTO_SPLIT_MIN_WIDTH ? 'split' : 'inline';
}
