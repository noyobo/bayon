import type { DiffHunk, DiffLine, FileDiff } from '../git/types';

/** Git's `color-moved=blocks` floor: a run shorter than this stays add/delete. */
const MOVED_BLOCK_CHARS = 20;

type MovedSnapshot = {
  hunks: {
    hunk: DiffHunk;
    lines: { line: DiffLine; kind: DiffLine['kind']; content: string }[];
  }[];
  moved: Set<DiffLine>;
  addedBlocks: number;
  deletedBlocks: number;
};

const snapshots = new WeakMap<FileDiff, MovedSnapshot>();

function matchesSnapshot(diff: FileDiff, snapshot: MovedSnapshot): boolean {
  return (
    diff.hunks.length === snapshot.hunks.length &&
    diff.hunks.every((hunk, index) => {
      const saved = snapshot.hunks[index];
      return (
        hunk === saved.hunk &&
        hunk.lines.length === saved.lines.length &&
        hunk.lines.every((line, lineIndex) => {
          const before = saved.lines[lineIndex];
          return (
            line === before.line && line.kind === before.kind && line.content === before.content
          );
        })
      );
    })
  );
}

/**
 * Mark identical added and removed runs as moved.
 *
 * Exact block equality and a 20-alphanumeric floor. One edited line
 * inside a move stays red/green. Upgrade path: git's zebra alignment.
 * Kind stays addition or deletion so stage and next-change still see a change.
 */
export function markMovedLines(diff: FileDiff) {
  let snapshot = snapshots.get(diff);
  const cached = !!snapshot && matchesSnapshot(diff, snapshot);
  if (!snapshot || !cached) {
    const moved = new Set<DiffLine>();
    const added = new Map<string, { runs: DiffLine[][]; used: number }>();
    const addedRuns = changedRuns(diff, 'addition');
    const deletedRuns = changedRuns(diff, 'deletion');
    for (const run of addedRuns) {
      if (alnumCount(run) < MOVED_BLOCK_CHARS) continue;
      const key = runKey(run);
      const bucket = added.get(key) ?? { runs: [], used: 0 };
      bucket.runs.push(run);
      added.set(key, bucket);
    }
    for (const del of deletedRuns) {
      if (alnumCount(del) < MOVED_BLOCK_CHARS) continue;
      const bucket = added.get(runKey(del));
      if (!bucket || bucket.used === bucket.runs.length) continue;
      const add = bucket.runs[bucket.used++];
      for (const line of del) moved.add(line);
      for (const line of add) moved.add(line);
    }
    snapshot = {
      hunks: diff.hunks.map((hunk) => ({
        hunk,
        lines: hunk.lines.map((line) => ({ line, kind: line.kind, content: line.content })),
      })),
      moved,
      addedBlocks: addedRuns.length,
      deletedBlocks: deletedRuns.length,
    };
    snapshots.set(diff, snapshot);
  }

  // Expanded paints share line objects. Restore this paint's marks even when
  // another paint has classified those objects since the last render.
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      if (snapshot.moved.has(line)) line.moved = true;
      else if (line.moved) delete line.moved;
    }
  }
  return {
    moved_cached: cached,
    addedBlocks: snapshot.addedBlocks,
    deletedBlocks: snapshot.deletedBlocks,
    movedLines: snapshot.moved.size,
  };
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
    const content = line.content;
    for (let i = 0; i < content.length; i++) {
      const code = content.charCodeAt(i);
      const digit = code >= 48 && code <= 57;
      const upper = code >= 65 && code <= 90;
      const lower = code >= 97 && code <= 122;
      if (digit || upper || lower) {
        n++;
        if (n === MOVED_BLOCK_CHARS) return n;
      }
    }
  }
  return n;
}
