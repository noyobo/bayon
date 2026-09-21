import type { DiffHunk, DiffLine, FileDiff } from '../git/types';
import { pairHunkLines } from './pairHunk';

function keepChange(line: DiffLine): boolean {
  return line.content.trim().length > 0;
}

function hunkWithoutWhitespace(hunk: DiffHunk): DiffHunk | null {
  const lines: DiffLine[] = [];
  for (const pair of pairHunkLines(hunk)) {
    if (pair.left && pair.right && pair.left !== pair.right) {
      if (pair.left.content.trim() === pair.right.content.trim()) continue;
      lines.push(pair.left, pair.right);
      continue;
    }
    if (pair.left?.kind === 'deletion') {
      if (keepChange(pair.left)) lines.push(pair.left);
      continue;
    }
    if (pair.right?.kind === 'addition') {
      if (keepChange(pair.right)) lines.push(pair.right);
      continue;
    }
    if (pair.left) lines.push(pair.left);
  }
  if (!lines.some((line) => line.kind !== 'context')) return null;
  return { ...hunk, lines };
}

/** Drop add/del pairs that differ only by whitespace. Demo + tests; engine uses libgit2. */
export function ignoreWhitespaceDiff(diff: FileDiff): FileDiff {
  if (diff.isBinary || diff.isImage) return diff;
  const hunks: DiffHunk[] = [];
  let additions = 0;
  let deletions = 0;
  for (const hunk of diff.hunks) {
    const next = hunkWithoutWhitespace(hunk);
    if (!next) continue;
    hunks.push(next);
    for (const line of next.lines) {
      if (line.kind === 'addition') additions += 1;
      if (line.kind === 'deletion') deletions += 1;
    }
  }
  return { ...diff, hunks, additions, deletions };
}
