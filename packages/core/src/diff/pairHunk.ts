import type { DiffHunk, DiffLine } from '../git/types';

export interface LinePair {
  left: DiffLine | null;
  right: DiffLine | null;
}

/** Largest removed×added product we align. Beyond this, fall back to positional pairing. */
export const MAX_ALIGNMENT_CELLS = 4096;

/** Minimum Dice coefficient to treat two lines as a modification rather than delete+insert. */
export const MIN_PAIR_SIMILARITY = 0.5;

function bigrams(text: string): Array<[string, string]> {
  const chars = [...text];
  if (chars.length < 2) return [[chars[0], chars[0]]];
  const out: Array<[string, string]> = [];
  for (let i = 0; i < chars.length - 1; i++) out.push([chars[i], chars[i + 1]]);
  return out;
}

/** Character-bigram Dice coefficient over trimmed lines, in [0, 1]. */
export function lineSimilarity(left: string, right: string): number {
  const a = left.trim();
  const b = right.trim();
  if (a === b) return 1;
  if (!a || !b) return 0;
  const leftBigrams = bigrams(a);
  const rightBigrams = bigrams(b);
  const total = leftBigrams.length + rightBigrams.length;
  let shared = 0;
  for (const pair of leftBigrams) {
    const at = rightBigrams.findIndex((other) => other[0] === pair[0] && other[1] === pair[1]);
    if (at >= 0) {
      rightBigrams.splice(at, 1);
      shared += 1;
    }
  }
  return (2 * shared) / total;
}

function positionalAlign(removed: number, added: number): Array<[number | null, number | null]> {
  const n = Math.max(removed, added);
  return Array.from({ length: n }, (_, i) => [i < removed ? i : null, i < added ? i : null]);
}

function alignPairs(removed: DiffLine[], added: DiffLine[]): Array<[number | null, number | null]> {
  const rows = removed.length;
  const columns = added.length;
  if (rows === 1 && columns === 1) return [[0, 0]];
  if (rows === 0 || columns === 0 || rows * columns > MAX_ALIGNMENT_CELLS) {
    return positionalAlign(rows, columns);
  }

  const score: number[][] = Array.from({ length: rows + 1 }, () => Array(columns + 1).fill(0));
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = columns - 1; j >= 0; j--) {
      const skipRemoval = score[i + 1][j];
      const skipAddition = score[i][j + 1];
      const similarity = lineSimilarity(removed[i].content, added[j].content);
      const paired =
        similarity >= MIN_PAIR_SIMILARITY
          ? similarity + score[i + 1][j + 1]
          : Number.NEGATIVE_INFINITY;
      score[i][j] = Math.max(paired, skipRemoval, skipAddition);
    }
  }

  const pairs: Array<[number | null, number | null]> = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < columns) {
    const similarity = lineSimilarity(removed[i].content, added[j].content);
    const paired =
      similarity >= MIN_PAIR_SIMILARITY
        ? similarity + score[i + 1][j + 1]
        : Number.NEGATIVE_INFINITY;
    if (paired >= score[i + 1][j] && paired >= score[i][j + 1]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (score[i + 1][j] >= score[i][j + 1]) {
      pairs.push([i, null]);
      i += 1;
    } else {
      pairs.push([null, j]);
      j += 1;
    }
  }
  while (i < rows) pairs.push([i++, null]);
  while (j < columns) pairs.push([null, j++]);
  return pairs;
}

export function pairHunkLines(hunk: DiffHunk): LinePair[] {
  const pairs: LinePair[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];

  const flush = () => {
    for (const [ri, ai] of alignPairs(removed, added)) {
      pairs.push({
        left: ri != null ? removed[ri] : null,
        right: ai != null ? added[ai] : null,
      });
    }
    removed = [];
    added = [];
  };

  for (const line of hunk.lines) {
    if (line.kind === 'deletion') removed.push(line);
    else if (line.kind === 'addition') added.push(line);
    else {
      flush();
      pairs.push({ left: line, right: line });
    }
  }
  flush();
  return pairs;
}
