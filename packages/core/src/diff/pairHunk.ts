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
