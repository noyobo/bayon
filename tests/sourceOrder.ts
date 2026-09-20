/**
 * Helpers for the structural tests that assert on source text. Both exist because
 * raw `indexOf` fails quietly: the Inspector assertions #132 left stale kept passing
 * for a release, and only surfaced when #135 moved the file again.
 */

/**
 * Asserts the needles appear in this order, and that each one is there at all.
 * Comparing bare `indexOf` results hides a missing *first* needle, because -1 sorts
 * before any real position.
 */
export function expectOrder(source: string, ...needles: readonly string[]): void {
  let previous = { needle: '', at: -1 };
  for (const needle of needles) {
    const at = source.indexOf(needle);
    if (at === -1) throw new Error(`expectOrder: not in source: ${needle}`);
    if (at < previous.at) {
      throw new Error(`expectOrder: ${needle} precedes ${previous.needle}, expected to follow it`);
    }
    previous = { needle, at };
  }
}

/**
 * The region of `source` from `start` up to `end`, with both markers required.
 * A missing end marker turns `slice(n, -1)` into nearly the whole file, so the
 * scoped assertions that follow would pass against unrelated code. `end` is looked
 * for past `start`, so a marker like `className="x` cannot end on its own quote.
 */
export function sliceBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  if (from === -1) throw new Error(`sliceBetween: not in source: ${start}`);
  const to = source.indexOf(end, from + start.length);
  if (to === -1) throw new Error(`sliceBetween: not after ${start}: ${end}`);
  return source.slice(from, to);
}
