import type { DiffLine, FileDiff } from '@bayon/core';
import type { DiffViewMode } from '@/features/ui/store';
import { HEADER_H, LINE_H } from './diffRow';
import { pairHunkLines } from './diffShared';
import {
  type ExpandButton,
  type ExpansionRow,
  placeExpandGaps,
  trailingExpandGaps,
} from './textDiffExpansion';

/** Expand gaps + EOF for one FlatDiff. Callers resolve lineCount vs mixed gaps upstream. */
export type ExpandChrome = {
  gaps: readonly ExpansionRow[];
  eof: boolean;
} | null;

export interface HeaderRow {
  kind: 'header';
  hunkIndex: number;
  header: string;
  buttons?: ExpandButton[];
  /** Side-local hunk Expand grows. Omitted when it matches `hunkIndex`. */
  expandHunk?: number;
  staged?: boolean;
  hidden?: number;
}
export interface LineRow {
  kind: 'line';
  line: DiffLine;
  pair: DiffLine | null;
  hunkIndex: number;
  lineIndex: number;
}
export interface PairRow {
  kind: 'pair';
  left: DiffLine | null;
  right: DiffLine | null;
  hunkIndex: number;
}
export interface ExpandRow {
  kind: 'expand';
  hunkIndex: number;
  buttons: ExpandButton[];
  hidden: number;
  staged?: boolean;
}
export interface EofRow {
  kind: 'eof';
  hunkIndex: number;
}

export type FlatRow = HeaderRow | LineRow | PairRow | ExpandRow | EofRow;
export type InlineFlatRow = HeaderRow | LineRow | ExpandRow | EofRow;
export type SplitFlatRow = HeaderRow | PairRow | ExpandRow | EofRow;

export function expandRowHeight(_buttons: ExpandButton[]): number {
  return HEADER_H * Math.max(1, _buttons.length);
}

export function flatRowHeight(row: FlatRow): number {
  if (row.kind === 'expand') return expandRowHeight(row.buttons);
  if (row.kind === 'header') return expandRowHeight(row.buttons ?? []);
  return LINE_H;
}

export function flatRowsHeight(rows: readonly FlatRow[]): number {
  let n = 0;
  for (const row of rows) n += flatRowHeight(row);
  return n;
}

/** Changed lines keep their identity through whole-file expansion. Index is the pre-expand hunk. */
export function originalHunkIndexes(diff: FileDiff): Map<DiffLine, number> {
  const indexOf = new Map<DiffLine, number>();
  diff.hunks.forEach((hunk, index) => {
    for (const line of hunk.lines) {
      if (line.kind !== 'context') indexOf.set(line, index);
    }
  });
  return indexOf;
}

export function mappedHunkIndex(
  lines: readonly (DiffLine | null | undefined)[],
  fallback: number,
  indexOf?: ReadonlyMap<DiffLine, number> | null,
): number {
  if (indexOf) {
    for (const line of lines) {
      const index = line && indexOf.get(line);
      if (index != null) return index;
    }
  }
  return fallback;
}

/** Point changed rows back at the git hunk whole-file expansion merged away. */
export function applyOriginalHunkIndex(
  rows: {
    kind: string;
    hunkIndex: number;
    line?: DiffLine;
    left?: DiffLine | null;
    right?: DiffLine | null;
  }[],
  indexOf: ReadonlyMap<DiffLine, number>,
): void {
  for (const row of rows) {
    if (row.kind === 'line' && row.line) {
      const index = indexOf.get(row.line);
      if (index != null) row.hunkIndex = index;
    } else if (row.kind === 'pair') {
      const index = mappedHunkIndex([row.left, row.right], -1, indexOf);
      if (index >= 0) row.hunkIndex = index;
    }
  }
}

export function isDiffFullyExpanded(diff: FileDiff, newLineCount?: number | null): boolean {
  if (diff.isBinary || diff.isImage || diff.hunks.length === 0) return false;
  if (diff.status === 'new' || diff.status === 'deleted') return true;
  const last = diff.hunks.at(-1);
  return !!(newLineCount != null && last && last.newStart + last.newLines - 1 >= newLineCount);
}

export function diffRowKey(row: FlatRow | undefined, index: number): string {
  if (!row) return String(index);
  if (row.kind === 'header') return `h:${row.hunkIndex}:${row.header}`;
  if (row.kind === 'expand') {
    const side = row.staged == null ? '' : row.staged ? 's:' : 'u:';
    return `e:${side}${row.hunkIndex}:${row.buttons.join(',')}`;
  }
  if (row.kind === 'eof') return `eof:${row.hunkIndex}`;
  if (row.kind === 'line') return `l:${row.hunkIndex}:${row.lineIndex}`;
  return `p:${row.hunkIndex}:${row.left?.oldLineNo ?? 'x'}:${row.right?.newLineNo ?? 'x'}:${row.left?.kind ?? ''}:${row.right?.kind ?? ''}`;
}

function flattenDiffRows<TRow extends LineRow | PairRow>(
  diff: FileDiff,
  hunkRows: (hunk: FileDiff['hunks'][number], hunkIndex: number) => TRow[],
  chrome: ExpandChrome,
): (HeaderRow | ExpandRow | TRow)[] {
  const rows: (HeaderRow | ExpandRow | TRow)[] = [];
  const gaps = chrome?.gaps ?? [];
  diff.hunks.forEach((hunk, hunkIndex) => {
    const { before, header } = placeExpandGaps(gaps, hunkIndex);
    for (const gap of before) {
      rows.push({
        kind: 'expand',
        hunkIndex: gap.hunkIndex,
        buttons: gap.buttons,
        hidden: gap.hidden,
        staged: gap.staged,
      });
    }
    rows.push({
      kind: 'header',
      hunkIndex,
      header: hunk.header,
      buttons: header?.buttons,
      expandHunk: header && header.hunkIndex !== hunkIndex ? header.hunkIndex : undefined,
      staged: header?.staged,
      hidden: header?.hidden,
    });
    rows.push(...hunkRows(hunk, hunkIndex));
  });
  for (const end of trailingExpandGaps(gaps, diff.hunks.length)) {
    rows.push({
      kind: 'expand',
      hunkIndex: end.hunkIndex,
      buttons: end.buttons,
      hidden: end.hidden,
      staged: end.staged,
    });
  }
  return rows;
}

function appendEof(
  rows: (InlineFlatRow | SplitFlatRow)[],
  diff: FileDiff,
  chrome: ExpandChrome,
): void {
  const eof = chrome?.eof ?? isDiffFullyExpanded(diff, null);
  if (eof) rows.push({ kind: 'eof', hunkIndex: diff.hunks.length - 1 });
}

export function flattenInlineDiff(diff: FileDiff, chrome: ExpandChrome = null): InlineFlatRow[] {
  const rows: InlineFlatRow[] = flattenDiffRows(
    diff,
    (hunk, hunkIndex) => {
      const pairs = pairHunkLines(hunk);
      const counterpart = new Map<DiffLine, DiffLine>();
      for (const pair of pairs) {
        if (pair.left && pair.right && pair.left !== pair.right) {
          counterpart.set(pair.left, pair.right);
          counterpart.set(pair.right, pair.left);
        }
      }
      return hunk.lines.map(
        (line, lineIndex): LineRow => ({
          kind: 'line',
          line,
          pair: counterpart.get(line) ?? null,
          hunkIndex,
          lineIndex,
        }),
      );
    },
    chrome,
  );
  appendEof(rows, diff, chrome);
  return rows;
}

export function flattenSplitDiff(diff: FileDiff, chrome: ExpandChrome = null): SplitFlatRow[] {
  const rows: SplitFlatRow[] = flattenDiffRows(
    diff,
    (hunk, hunkIndex) =>
      pairHunkLines(hunk).map(
        (pair): PairRow => ({
          kind: 'pair',
          left: pair.left,
          right: pair.right,
          hunkIndex,
        }),
      ),
    chrome,
  );
  appendEof(rows, diff, chrome);
  return rows;
}

/** One FlatDiff for painters, Minimap / N/P, and find. */
export function buildFlatDiff(
  diff: FileDiff,
  view: DiffViewMode,
  chrome: ExpandChrome = null,
): FlatRow[] {
  return view === 'split' ? flattenSplitDiff(diff, chrome) : flattenInlineDiff(diff, chrome);
}

type ChangeKind = 'addition' | 'deletion' | 'mixed' | 'moved';

/** Minimap paint. `moved` replaces add/delete; the line kind itself stays. */
function paintKind(line: DiffLine): ChangeKind | null {
  if (line.kind === 'context') return null;
  if (line.moved) return 'moved';
  return line.kind === 'addition' ? 'addition' : 'deletion';
}

function changeKindOfRow(row: FlatRow): ChangeKind | null {
  if (row.kind === 'line') return paintKind(row.line);
  if (row.kind === 'pair') {
    const left = row.left ? paintKind(row.left) : null;
    const right = row.right ? paintKind(row.right) : null;
    if (!left && !right) return null;
    if (left && right && left !== right) return 'mixed';
    return left ?? right;
  }
  return null;
}

export interface ChangeRegion {
  start: number;
  end: number;
  kind: ChangeKind;
  hunkIndex: number;
  startPx: number;
  endPx: number;
}

/** Regions from a FlatDiff already built — no second flatten. */
export function changeRegionsFromRows(rows: readonly FlatRow[]): ChangeRegion[] {
  const regions: ChangeRegion[] = [];
  let px = 0;
  for (let i = 0; i < rows.length; ) {
    const kind = changeKindOfRow(rows[i]!);
    if (!kind) {
      px += flatRowHeight(rows[i]!);
      i += 1;
      continue;
    }
    const start = i;
    const startPx = px;
    const hunkIndex = rows[i]!.hunkIndex;
    let regionKind: ChangeKind = kind;
    px += flatRowHeight(rows[i]!);
    i += 1;
    while (i < rows.length) {
      const next = changeKindOfRow(rows[i]!);
      if (!next) break;
      if (next !== regionKind) regionKind = 'mixed';
      px += flatRowHeight(rows[i]!);
      i += 1;
    }
    regions.push({ start, end: i, kind: regionKind, hunkIndex, startPx, endPx: px });
  }
  return regions;
}

export function changeRegions(
  diff: FileDiff,
  view: DiffViewMode,
  chrome: ExpandChrome = null,
): ChangeRegion[] {
  return changeRegionsFromRows(buildFlatDiff(diff, view, chrome));
}

export interface ChangeBlock {
  fraction: number;
  kind: ChangeKind | 'context' | 'header';
  hunkIndex: number;
}

export function changeBlocksFromRows(rows: readonly FlatRow[]): ChangeBlock[] {
  const total = Math.max(flatRowsHeight(rows), 1);
  return changeRegionsFromRows(rows).map((region) => ({
    fraction: region.startPx / total,
    kind: region.kind,
    hunkIndex: region.hunkIndex,
  }));
}

export function changeBlocks(
  diff: FileDiff,
  view: DiffViewMode,
  chrome: ExpandChrome = null,
): ChangeBlock[] {
  return changeBlocksFromRows(buildFlatDiff(diff, view, chrome));
}

export function changeRegionLinesFromRows(rows: readonly FlatRow[], index: number): Set<DiffLine> {
  const out = new Set<DiffLine>();
  const region = changeRegionsFromRows(rows)[index];
  if (!region) return out;
  for (let i = region.start; i < region.end; i++) {
    const row = rows[i];
    if (!row) continue;
    if (row.kind === 'line' && row.line.kind !== 'context') out.add(row.line);
    if (row.kind === 'pair') {
      if (row.left && row.left.kind !== 'context') out.add(row.left);
      if (row.right && row.right.kind !== 'context') out.add(row.right);
    }
  }
  return out;
}

export function changeRegionLines(
  diff: FileDiff,
  view: DiffViewMode,
  index: number,
  chrome: ExpandChrome = null,
): Set<DiffLine> {
  return changeRegionLinesFromRows(buildFlatDiff(diff, view, chrome), index);
}

export function flatDiffExtent(
  diff: FileDiff,
  view: DiffViewMode,
  chrome: ExpandChrome = null,
): { rows: FlatRow[]; totalPx: number } {
  const rows = buildFlatDiff(diff, view, chrome);
  return { rows, totalPx: Math.max(flatRowsHeight(rows), 1) };
}

export function flatDiffExtentFromRows(rows: readonly FlatRow[]): {
  rows: readonly FlatRow[];
  totalPx: number;
} {
  return { rows, totalPx: Math.max(flatRowsHeight(rows), 1) };
}
