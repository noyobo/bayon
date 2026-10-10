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

/** Unicode words, identifier subwords and complete code points share one token model. */
export function tokenizeLine(line: string): string[] {
  return (line.match(/\p{Script=Han}|[\p{L}\p{M}\p{N}]+|_+|\s+|[^\s]/gu) ?? []).flatMap((token) =>
    token.split(/(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u),
  );
}

/**
 * Unique-word Dice similarity. Punctuation and repeated tokens do not count.
 * A single replaced line still pairs (see `alignGap`), so this only decides
 * among several candidates.
 */
const PAIR_SIMILARITY = 0.6;

/**
 * ponytail: past this many candidate pairs the gap zips by position.
 * Upgrade path: a windowed search instead of giving up on the whole gap.
 */
const ALIGN_GAP_MAX_PAIRS = 4_096;

function zipSides(m: number, n: number): AlignedPair[] {
  const out: AlignedPair[] = [];
  for (let i = 0; i < Math.max(m, n); i++) out.push({ a: i < m ? i : null, b: i < n ? i : null });
  return out;
}

function wordsOf(text: string): Set<string> {
  return new Set(
    tokenizeLine(text)
      .filter((token) => /[\p{L}\p{N}]/u.test(token))
      .map((token) => token.toLowerCase()),
  );
}

function lineSimilarity(a: string, b: string, left: Set<string>, right: Set<string>): number {
  if (left.size === 0 && right.size === 0) return a.trim() === b.trim() ? 1 : 0;
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return (2 * shared) / (left.size + right.size);
}

/**
 * Pair a run globally in order, maximizing similarity instead of taking the
 * first plausible candidate. Skipped lines remain one-sided.
 */
function alignGap(
  linesA: readonly string[],
  idxA: number[],
  linesB: readonly string[],
  idxB: number[],
): AlignedPair[] {
  if (idxA.length === 1 && idxB.length === 1) return [{ a: idxA[0], b: idxB[0] }];
  if (idxA.length * idxB.length > ALIGN_GAP_MAX_PAIRS) {
    const out: AlignedPair[] = [];
    const n = Math.max(idxA.length, idxB.length);
    for (let i = 0; i < n; i++) out.push({ a: idxA[i] ?? null, b: idxB[i] ?? null });
    return out;
  }
  const m = idxA.length;
  const n = idxB.length;
  const scores = new Float64Array((m + 1) * (n + 1));
  const similarity = new Float64Array(m * n);
  const wordsA = idxA.map((index) => wordsOf(linesA[index]));
  const wordsB = idxB.map((index) => wordsOf(linesB[index]));
  const at = (i: number, j: number) => scores[i * (n + 1) + j];
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      const score = lineSimilarity(linesA[idxA[i]], linesB[idxB[j]], wordsA[i], wordsB[j]);
      similarity[i * n + j] = score;
      scores[i * (n + 1) + j] = Math.max(
        at(i + 1, j),
        at(i, j + 1),
        score >= PAIR_SIMILARITY ? score + at(i + 1, j + 1) : -1,
      );
    }
  }
  const out: AlignedPair[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    const score = similarity[i * n + j];
    if (score >= PAIR_SIMILARITY && at(i, j) === score + at(i + 1, j + 1)) {
      out.push({ a: idxA[i++], b: idxB[j++] });
    } else if (at(i + 1, j) >= at(i, j + 1)) out.push({ a: idxA[i++], b: null });
    else out.push({ a: null, b: idxB[j++] });
  }
  while (i < m) out.push({ a: idxA[i++], b: null });
  while (j < n) out.push({ a: null, b: idxB[j++] });
  return out;
}

/**
 * Line up two sides of a conflict or a diff hunk. Identical lines anchor.
 * Between anchors, a line pairs with a later line only when the words still
 * match; a dissimilar line stays on its own row. One replaced line still
 * shares a row. Past the cell cap the whole pairing degrades to a plain zip.
 */
export function pairSides(a: string[], b: string[]): AlignedPair[] {
  if (a.length * b.length > PAIR_SIDES_MAX_CELLS) return zipSides(a.length, b.length);

  const out: AlignedPair[] = [];
  let onlyA: number[] = [];
  let onlyB: number[] = [];

  const flush = () => {
    out.push(...alignGap(a, onlyA, b, onlyB));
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
