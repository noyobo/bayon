export interface AlignedPair {
  a: number | null;
  b: number | null;
}

/**
 * Walk the LCS of two token arrays. Equal tokens come back paired; everything else
 * comes back as a one-sided step, in order.
 */
export function lcsSteps(a: string[], b: string[]): AlignedPair[] {
  const m = a.length;
  const n = b.length;
  const dp: Uint32Array = new Uint32Array((m + 1) * (n + 1));
  const at = (i: number, j: number) => dp[i * (n + 1) + j];

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i * (n + 1) + j] =
        a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }

  const steps: AlignedPair[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) steps.push({ a: i++, b: j++ });
    else if (at(i + 1, j) >= at(i, j + 1)) steps.push({ a: i++, b: null });
    else steps.push({ a: null, b: j++ });
  }
  while (i < m) steps.push({ a: i++, b: null });
  while (j < n) steps.push({ a: null, b: j++ });
  return steps;
}

export const PAIR_SIDES_MAX_CELLS = 250_000;

function zipSides(m: number, n: number): AlignedPair[] {
  const out: AlignedPair[] = [];
  for (let i = 0; i < Math.max(m, n); i++) out.push({ a: i < m ? i : null, b: i < n ? i : null });
  return out;
}

/**
 * Line up two sides of a conflict for a side-by-side read. Identical lines anchor, and
 * the changed runs between anchors zip pairwise so a word diff has something to compare.
 * Past the cell cap the pairing degrades to a plain zip.
 */
export function pairSides(a: string[], b: string[]): AlignedPair[] {
  if (a.length * b.length > PAIR_SIDES_MAX_CELLS) return zipSides(a.length, b.length);

  const out: AlignedPair[] = [];
  let onlyA: number[] = [];
  let onlyB: number[] = [];

  const flush = () => {
    const n = Math.max(onlyA.length, onlyB.length);
    for (let i = 0; i < n; i++) out.push({ a: onlyA[i] ?? null, b: onlyB[i] ?? null });
    onlyA = [];
    onlyB = [];
  };

  for (const step of lcsSteps(a, b)) {
    if (step.a !== null && step.b !== null) {
      flush();
      out.push(step);
    } else if (step.a !== null) onlyA.push(step.a);
    else onlyB.push(step.b as number);
  }
  flush();
  return out;
}
