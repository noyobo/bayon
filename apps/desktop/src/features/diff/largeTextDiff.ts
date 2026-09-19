import type { FileDiff } from '@angkorgit/core';
import { MAX_HIGHLIGHT_LENGTH } from '@/shared/highlight';

/** Same as GitHub Desktop's `MaxReasonableDiffSize` (70MB / 16). */
export const MAX_REASONABLE_DIFF_CHARS = Math.floor(70e6 / 16);

/** Same as GitHub Desktop's `MaxCharactersPerLine`. */
export const MAX_CHARACTERS_PER_LINE = MAX_HIGHLIGHT_LENGTH;

export function isLargeTextLines(lines: Iterable<string>): boolean {
  let total = 0;
  for (const line of lines) {
    if (line.length > MAX_CHARACTERS_PER_LINE) return true;
    total += line.length;
    if (total >= MAX_REASONABLE_DIFF_CHARS) return true;
  }
  return false;
}

export function isLargeTextDiff(diff: FileDiff): boolean {
  if (diff.isBinary || diff.isImage) return false;
  return isLargeTextLines(hunkContents(diff));
}

function* hunkContents(diff: FileDiff): Iterable<string> {
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) yield line.content;
  }
}
