import type { DiffHunk, DiffLine } from '../git/types';
import { pairSides } from './pairSides';

export interface LinePair {
  left: DiffLine | null;
  right: DiffLine | null;
}

/**
 * Pair a hunk for split view and word diff. Identical lines anchor. Between
 * them, a similar line shares a row and a dissimilar line sits opposite an
 * empty cell. Inline and split both read these pairs.
 */
export function pairHunkLines(hunk: DiffHunk): LinePair[] {
  const pairs: LinePair[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];

  const flush = () => {
    // One side empty: every populated line can only sit opposite an empty
    // cell, so skip the alignment that would tokenize each line to reach
    // that answer. Same pairs, none of the word work.
    if (removed.length === 0 || added.length === 0) {
      for (const line of removed) pairs.push({ left: line, right: null });
      for (const line of added) pairs.push({ left: null, right: line });
      removed = [];
      added = [];
      return;
    }
    for (const step of pairSides(
      removed.map((line) => line.content),
      added.map((line) => line.content),
    )) {
      pairs.push({
        left: step.a === null ? null : removed[step.a],
        right: step.b === null ? null : added[step.b],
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
