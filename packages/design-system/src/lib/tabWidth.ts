/** `gap-0.5` between tabs. */
export const TAB_GAP_PX = 2;

export const TAB_SIZE = {
  sm: { min: 72, max: 128, pinned: 32 },
  md: { min: 96, max: 176, pinned: 36 },
} as const;

export function computeTabWidth(
  available: number,
  count: number,
  min: number,
  max: number,
): number {
  if (count <= 0) return 0;
  if (available <= 0) return min;
  return Math.min(max, Math.max(min, Math.floor(available / count)));
}

/** Unpinned tab pixel width after reserved pinned slots and gaps. */
export function computeUnpinnedWidth(
  available: number,
  unpinnedCount: number,
  pinnedCount: number,
  min: number,
  max: number,
  pinnedWidth: number,
  gap = TAB_GAP_PX,
): number {
  const gaps = Math.max(0, unpinnedCount + pinnedCount - 1) * gap;
  const leftover = available - pinnedCount * pinnedWidth - gaps;
  return computeTabWidth(leftover, unpinnedCount, min, max);
}
