/** Next change index for N / P. Stops at the ends. `-1` means not yet on a change. */
export function nextChangeIndex(current: number, direction: 1 | -1, count: number): number | null {
  const next = current < 0 ? (direction === 1 ? 0 : -1) : current + direction;
  if (next < 0 || next >= count) return null;
  return next;
}
