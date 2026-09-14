import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import { useEffect, useMemo, useRef, useState } from 'react';

/** GitHub Desktop `DefaultDiffExpansionStep`. */
export const DEFAULT_EXPAND_STEP = 20;
/** GitHub Desktop `MaxHighlightContentLength`. */
export const MAX_EXPAND_BYTES = 1024 * 1024;

export type ExpansionKind = 'up' | 'down';
export type ExpansionType = 'none' | 'up' | 'down' | 'both' | 'short';
export type ExpandButton = 'up' | 'down' | 'all';

export interface ExpansionRow {
  at: number;
  hunkIndex: number;
  buttons: ExpandButton[];
  hidden: number;
}

export function unmodifiedLabel(n: number): string {
  return `${n} unmodified ${n === 1 ? 'line' : 'lines'}`;
}

/** Map an expand-bar click to the hunk it should grow. Long-gap Down grows the hunk above. */
export function expandClickTarget(
  hunkIndex: number,
  button: ExpandButton,
  buttons: ExpandButton[],
): { hunkIndex: number; kind: ExpansionKind } {
  const kind: ExpansionKind = button === 'down' ? 'down' : 'up';
  if (button === 'down' && buttons.includes('up')) {
    return { hunkIndex: hunkIndex - 1, kind };
  }
  return { hunkIndex, kind };
}

export function attachesToHunkHeader(buttons: ExpandButton[]): boolean {
  return !(buttons.length === 1 && buttons[0] === 'down');
}

export function splitFileLines(text: string): string[] {
  if (text.length === 0) return [];
  const lines = text.split('\n');
  if (text.endsWith('\n')) lines.pop();
  return lines;
}

export function canExpandDiff(diff: FileDiff | null, fileText: string | null): boolean {
  if (!diff || fileText == null) return false;
  if (diff.isBinary || diff.isImage || diff.hunks.length === 0) return false;
  if (diff.status === 'new' || diff.status === 'deleted') return false;
  if (new TextEncoder().encode(fileText).length > MAX_EXPAND_BYTES) return false;
  return true;
}

export function getHunkExpansionType(
  hunkIndex: number,
  hunk: DiffHunk,
  previous: DiffHunk | null,
): ExpansionType {
  if (hunkIndex === 0) {
    return hunk.oldStart > 1 && hunk.newStart > 1 ? 'up' : 'none';
  }
  if (!previous) return 'none';
  const distance = hunk.oldStart - previous.oldStart - previous.oldLines;
  if (distance <= 0) return 'none';
  if (distance <= DEFAULT_EXPAND_STEP) return 'short';
  return 'both';
}

export function expansionRows(diff: FileDiff, newLineCount: number): ExpansionRow[] {
  if (diff.isBinary || diff.isImage || diff.hunks.length === 0) return [];
  if (diff.status === 'new' || diff.status === 'deleted') return [];
  const rows: ExpansionRow[] = [];
  for (let i = 0; i < diff.hunks.length; i++) {
    const hunk = diff.hunks[i];
    const previous = i > 0 ? diff.hunks[i - 1] : null;
    const type = getHunkExpansionType(i, hunk, previous);
    const hidden = previous
      ? Math.max(0, hunk.newStart - (previous.newStart + previous.newLines))
      : Math.max(0, hunk.newStart - 1);
    if (type === 'up') rows.push({ at: i, hunkIndex: i, buttons: ['up'], hidden });
    else if (type === 'short') rows.push({ at: i, hunkIndex: i, buttons: ['all'], hidden });
    else if (type === 'both') rows.push({ at: i, hunkIndex: i, buttons: ['down', 'up'], hidden });
  }
  const last = diff.hunks[diff.hunks.length - 1];
  if (last && last.newStart + last.newLines - 1 < newLineCount) {
    rows.push({
      at: diff.hunks.length,
      hunkIndex: diff.hunks.length - 1,
      buttons: ['down'],
      hidden: newLineCount - (last.newStart + last.newLines - 1),
    });
  }
  return rows;
}

function rewriteHeader(
  header: string,
  oldStart: number,
  oldLines: number,
  newStart: number,
  newLines: number,
): string {
  const rest = header.replace(/^@@.*?@@/, '');
  return `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@${rest}`;
}

function mergeHunks(first: DiffHunk, second: DiffHunk): DiffHunk {
  const oldStart = first.oldStart;
  const oldLines = first.oldLines + second.oldLines;
  const newStart = first.newStart;
  const newLines = first.newLines + second.newLines;
  return {
    header: rewriteHeader(first.header, oldStart, oldLines, newStart, newLines),
    oldStart,
    oldLines,
    newStart,
    newLines,
    lines: [...first.lines, ...second.lines],
  };
}

function contextLines(
  contents: readonly string[],
  fromNew: number,
  count: number,
  fromOld: number,
): DiffLine[] {
  const lines: DiffLine[] = [];
  for (let i = 0; i < count; i++) {
    lines.push({
      kind: 'context',
      oldLineNo: fromOld + i,
      newLineNo: fromNew + i,
      content: contents[fromNew + i - 1] ?? '',
    });
  }
  return lines;
}

export function expandTextDiffHunk(
  diff: FileDiff,
  hunkIndex: number,
  kind: ExpansionKind,
  newContentLines: readonly string[],
  step = DEFAULT_EXPAND_STEP,
): FileDiff | undefined {
  const hunk = diff.hunks[hunkIndex];
  if (!hunk) return undefined;

  const isUp = kind === 'up';
  const adjacentIndex = isUp
    ? hunkIndex > 0
      ? hunkIndex - 1
      : null
    : hunkIndex < diff.hunks.length - 1
      ? hunkIndex + 1
      : null;
  const adjacent = adjacentIndex !== null ? diff.hunks[adjacentIndex] : null;

  let from = isUp ? hunk.newStart - step : hunk.newStart + hunk.newLines;
  let to = isUp ? hunk.newStart : hunk.newStart + hunk.newLines + step;
  let merge = false;

  if (adjacent) {
    if (isUp) {
      const upLimit = adjacent.newStart + adjacent.newLines;
      from = Math.max(from, upLimit);
      merge = from === upLimit;
    } else {
      const downLimit = adjacent.newStart;
      to = Math.min(to, downLimit);
      merge = to === downLimit;
    }
  }

  from = Math.max(from, 1);
  to = Math.min(to, newContentLines.length + 1);
  const add = Math.max(0, to - from);
  if (add === 0) return undefined;

  const added = contextLines(
    newContentLines,
    from,
    add,
    isUp ? hunk.oldStart - add : hunk.oldStart + hunk.oldLines,
  );

  const oldStart = isUp ? hunk.oldStart - add : hunk.oldStart;
  const newStart = isUp ? hunk.newStart - add : hunk.newStart;
  const oldLines = hunk.oldLines + add;
  const newLines = hunk.newLines + add;
  let updated: DiffHunk = {
    header: rewriteHeader(hunk.header, oldStart, oldLines, newStart, newLines),
    oldStart,
    oldLines,
    newStart,
    newLines,
    lines: isUp ? [...added, ...hunk.lines] : [...hunk.lines, ...added],
  };

  let prevEnd = hunkIndex;
  let nextStart = hunkIndex + 1;
  if (merge && adjacent) {
    if (isUp) {
      updated = mergeHunks(adjacent, updated);
      prevEnd = hunkIndex - 1;
      nextStart = hunkIndex + 1;
    } else {
      updated = mergeHunks(updated, adjacent);
      prevEnd = hunkIndex;
      nextStart = hunkIndex + 2;
    }
  }

  const lastNew = updated.newStart + updated.newLines - 1;
  const following = lastNew >= newContentLines.length ? [] : diff.hunks.slice(nextStart);

  return {
    ...diff,
    hunks: [...diff.hunks.slice(0, prevEnd), updated, ...following],
  };
}

export function expandWholeTextDiff(diff: FileDiff, newContentLines: readonly string[]): FileDiff {
  let result = diff;
  const step = Math.max(newContentLines.length, DEFAULT_EXPAND_STEP);
  for (let i = 0; i < 10_000; i++) {
    const first = result.hunks[0];
    if (!first) return result;
    const up = first.oldStart > 1 && first.newStart > 1;
    if (result.hunks.length === 1 && !up) break;
    const next = expandTextDiffHunk(result, 0, up ? 'up' : 'down', newContentLines, step);
    if (!next) break;
    result = next;
  }
  const down = expandTextDiffHunk(result, 0, 'down', newContentLines, step);
  return down ?? result;
}

export function useExpandedDiff(
  original: FileDiff | null,
  fileText: string | null,
  wholeFile: boolean,
) {
  const source = useRef(original);
  const [live, setLive] = useState(original);
  useEffect(() => {
    source.current = original;
    setLive(original);
  }, [original]);
  useEffect(() => {
    if (wholeFile) setLive(original);
  }, [wholeFile, original]);

  const lines = useMemo(() => (fileText == null ? null : splitFileLines(fileText)), [fileText]);
  const expandable = canExpandDiff(original, fileText);

  const shown = useMemo(() => {
    if (!original) return null;
    if (source.current !== original) return original;
    if (wholeFile && expandable && lines) {
      return expandWholeTextDiff(original, lines);
    }
    return live ?? original;
  }, [original, live, wholeFile, expandable, lines]);

  const expand = (hunkIndex: number, kind: ExpansionKind) => {
    if (!lines || !live) return;
    const next = expandTextDiffHunk(live, hunkIndex, kind, lines);
    if (next) setLive(next);
  };

  return { shown, expand, expandable, lineCount: lines?.length ?? null };
}
