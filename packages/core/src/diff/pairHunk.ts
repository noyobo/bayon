import type { DiffHunk, DiffLine } from '../git/types';

export interface LinePair {
  left: DiffLine | null;
  right: DiffLine | null;
}

/** Zip deletions with additions in order. Extra lines sit opposite an empty cell. */
export function pairHunkLines(hunk: DiffHunk): LinePair[] {
  const pairs: LinePair[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];

  const flush = () => {
    const n = Math.max(removed.length, added.length);
    for (let i = 0; i < n; i++) {
      pairs.push({
        left: removed[i] ?? null,
        right: added[i] ?? null,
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
