import type { DiffLine, FileDiff } from '../git/types';

/** Git's `color-moved=blocks` floor: a run shorter than this stays add/delete. */
const MOVED_BLOCK_CHARS = 20;

/**
 * Mark identical added and removed runs as moved.
 *
 * ponytail: exact block equality and a 20-alphanumeric floor. One edited line
 * inside a move stays red/green. Upgrade path: git's zebra alignment.
 * Kind stays addition or deletion so stage and next-change still see a change.
 */
export function markMovedLines(diff: FileDiff): void {
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      if (line.moved) delete line.moved;
    }
  }

  const added = changedRuns(diff, 'addition');
  const used = new Set<number>();
  for (const del of changedRuns(diff, 'deletion')) {
    if (alnumCount(del) < MOVED_BLOCK_CHARS) continue;
    const key = runKey(del);
    const idx = added.findIndex(
      (run, i) => !used.has(i) && alnumCount(run) >= MOVED_BLOCK_CHARS && runKey(run) === key,
    );
    if (idx < 0) continue;
    used.add(idx);
    for (const line of del) line.moved = true;
    for (const line of added[idx]) line.moved = true;
  }
}

function changedRuns(diff: FileDiff, kind: 'addition' | 'deletion'): DiffLine[][] {
  const runs: DiffLine[][] = [];
  for (const hunk of diff.hunks) {
    let cur: DiffLine[] = [];
    const flush = () => {
      if (cur.length > 0) runs.push(cur);
      cur = [];
    };
    for (const line of hunk.lines) {
      if (line.kind === kind) cur.push(line);
      else flush();
    }
    flush();
  }
  return runs;
}

function runKey(lines: readonly DiffLine[]): string {
  return lines.map((line) => line.content).join('\n');
}

function alnumCount(lines: readonly DiffLine[]): number {
  let n = 0;
  for (const line of lines) {
    for (let i = 0; i < line.content.length; i++) {
      const code = line.content.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const upper = code >= 65 && code <= 90;
      const lower = code >= 97 && code <= 122;
      if (digit || upper || lower) n++;
    }
  }
  return n;
}
