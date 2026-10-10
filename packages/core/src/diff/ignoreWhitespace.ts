import type { DiffHunk, DiffLine, FileDiff } from '../git/types';
import { pairHunkLines } from './pairHunk';

function comparable(text: string): string {
  return text.replace(/\s+/gu, '');
}

function hunkWithoutWhitespace(hunk: DiffHunk): DiffHunk | null {
  const lines: DiffLine[] = [];
  const originals = new Map<DiffLine, DiffLine>();
  const normalized = hunk.lines.map((line) => {
    const compared = { ...line, content: comparable(line.content) };
    originals.set(compared, line);
    return compared;
  });
  for (const compared of pairHunkLines({ ...hunk, lines: normalized })) {
    const pair = {
      left: compared.left ? originals.get(compared.left)! : null,
      right: compared.right ? originals.get(compared.right)! : null,
    };
    if (pair.left && pair.right && pair.left !== pair.right) {
      if (comparable(pair.left.content) === comparable(pair.right.content)) {
        lines.push({ ...pair.right, kind: 'context', oldLineNo: pair.left.oldLineNo });
        continue;
      }
      lines.push(pair.left, pair.right);
      continue;
    }
    if (pair.left?.kind === 'deletion') {
      lines.push(pair.left);
      continue;
    }
    if (pair.right?.kind === 'addition') {
      lines.push(pair.right);
      continue;
    }
    if (pair.left) lines.push(pair.left);
  }
  if (!lines.some((line) => line.kind !== 'context')) return null;
  return { ...hunk, lines };
}

/** Filter paired whitespace changes without losing context coordinates. */
export function ignoreWhitespaceDiff(diff: FileDiff, mode: boolean = true): FileDiff {
  if (!mode) return diff;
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
