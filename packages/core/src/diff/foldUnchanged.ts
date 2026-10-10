import type { DiffHunk, FileDiff } from '../git/types';

/** Fold context inside a patch while retaining the original changed-line objects. */
export function foldUnchangedDiff(diff: FileDiff, context = 3): FileDiff {
  if (diff.isBinary || diff.isImage || diff.status === 'new' || diff.status === 'deleted')
    return diff;
  const hunks: DiffHunk[] = [];
  for (const hunk of diff.hunks) {
    const windows: { start: number; end: number }[] = [];
    hunk.lines.forEach((line, index) => {
      if (line.kind === 'context') return;
      const start = Math.max(0, index - context);
      const end = Math.min(hunk.lines.length, index + context + 1);
      const previous = windows.at(-1);
      if (previous && start <= previous.end) previous.end = end;
      else windows.push({ start, end });
    });
    if (
      !windows.length ||
      (windows.length === 1 && windows[0].start === 0 && windows[0].end === hunk.lines.length)
    ) {
      hunks.push(hunk);
      continue;
    }
    let oldNo = hunk.oldStart;
    let newNo = hunk.newStart;
    let cursor = 0;
    for (const window of windows) {
      while (cursor < window.start) {
        const line = hunk.lines[cursor++];
        if (line.kind !== 'addition') oldNo++;
        if (line.kind !== 'deletion') newNo++;
      }
      const lines = hunk.lines.slice(window.start, window.end);
      const oldLines = lines.filter((line) => line.kind !== 'addition').length;
      const newLines = lines.filter((line) => line.kind !== 'deletion').length;
      hunks.push({
        ...hunk,
        header: `@@ -${oldNo},${oldLines} +${newNo},${newLines} @@${hunk.header.split('@@')[2] ?? ''}`,
        oldStart: oldNo,
        newStart: newNo,
        oldLines,
        newLines,
        lines,
      });
      oldNo += oldLines;
      newNo += newLines;
      cursor = window.end;
    }
  }
  return hunks.every((hunk, index) => hunk === diff.hunks[index]) &&
    hunks.length === diff.hunks.length
    ? diff
    : { ...diff, hunks };
}
