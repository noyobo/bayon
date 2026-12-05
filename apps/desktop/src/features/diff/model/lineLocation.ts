import type { DiffLine, FileDiff } from '@bayon/core';

export function lineLocation(
  file: Pick<FileDiff, 'path' | 'oldPath'>,
  line: DiffLine,
  side?: 'old' | 'new',
  column?: number | null,
): string | null {
  const old = (side ?? (line.kind === 'deletion' ? 'old' : 'new')) === 'old';
  const number = old ? line.oldLineNo : line.newLineNo;
  if (number === null) return null;

  const path = old ? (file.oldPath ?? file.path) : file.path;
  return column == null ? `${path}:${number}` : `${path}:${number}:${column}`;
}

/** DOM offsets and horizontal windows count UTF-16 units. The copied column counts code points. */
export function sourceColumn(
  content: string,
  windowStart: number,
  paintedOffset: number | null,
): number | null {
  if (paintedOffset === null || paintedOffset < 0 || !Number.isInteger(windowStart)) return null;
  const offset = windowStart + paintedOffset;
  if (offset < 0 || offset >= content.length) return null;
  // A horizontal window can begin on the low surrogate of a character.
  return Array.from(content.slice(0, characterStart(content, offset))).length + 1;
}

export function characterStart(text: string, offset: number): number {
  return offset > 0 &&
    /[\uDC00-\uDFFF]/.test(text.charAt(offset)) &&
    /[\uD800-\uDBFF]/.test(text.charAt(offset - 1))
    ? offset - 1
    : offset;
}
