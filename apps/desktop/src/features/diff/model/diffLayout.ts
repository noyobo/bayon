import type { DiffViewMode, DiffViewPreference } from '@/features/ui/store';

export const AUTO_SPLIT_MIN_WIDTH = 900;

export function resolveDiffView(preference: DiffViewPreference, width: number): DiffViewMode {
  if (preference !== 'auto') return preference;
  return width >= AUTO_SPLIT_MIN_WIDTH ? 'split' : 'inline';
}
