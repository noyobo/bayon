/** Same rule as Rust `can_fast_forward`: current tip is strictly behind the other. */
export function canFastForwardAheadBehind(targetUnique: number, sourceUnique: number): boolean {
  return targetUnique === 0 && sourceUnique > 0;
}
