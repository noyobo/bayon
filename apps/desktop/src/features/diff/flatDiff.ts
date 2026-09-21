import type { DiffLine, FileDiff } from '@bayon/core';
import type { DiffViewMode } from '@/features/ui/store';
import type { ExpansionRow } from './textDiffExpansion';
import {
  type FlatRow,
  flatRowHeight,
  flatRowsHeight,
  flattenInlineDiff,
  flattenSplitDiff,
} from './VirtualDiff';

export type { FlatRow };
export { flatRowHeight, flatRowsHeight, flattenInlineDiff, flattenSplitDiff };

/** One FlatDiff for painters, Minimap / N/P, and search. */
export function buildFlatDiff(
  diff: FileDiff,
  view: DiffViewMode,
  newLineCount?: number | null,
  gaps?: readonly ExpansionRow[] | null,
): FlatRow[] {
  return view === 'split'
    ? flattenSplitDiff(diff, newLineCount, gaps)
    : flattenInlineDiff(diff, newLineCount, gaps);
}

type ChangeKind = 'addition' | 'deletion' | 'mixed';

function changeKindOfRow(row: FlatRow): ChangeKind | null {
  if (row.kind === 'line') {
    if (row.line.kind === 'addition') return 'addition';
    if (row.line.kind === 'deletion') return 'deletion';
    return null;
  }
  if (row.kind === 'pair') {
    const left =
      row.left && row.left.kind !== 'context'
        ? row.left.kind === 'deletion'
          ? 'deletion'
          : 'addition'
        : null;
    const right =
      row.right && row.right.kind !== 'context'
        ? row.right.kind === 'addition'
          ? 'addition'
          : 'deletion'
        : null;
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
  /** Pixel offset of `start` within the FlatDiff. */
  startPx: number;
  /** Pixel offset of `end` within the FlatDiff. */
  endPx: number;
}

export function changeRegions(
  diff: FileDiff,
  view: DiffViewMode,
  newLineCount?: number | null,
  gaps?: readonly ExpansionRow[] | null,
): ChangeRegion[] {
  const rows = buildFlatDiff(diff, view, newLineCount, gaps);
  const regions: ChangeRegion[] = [];
  let px = 0;
  for (let i = 0; i < rows.length; ) {
    const kind = changeKindOfRow(rows[i]);
    if (!kind) {
      px += flatRowHeight(rows[i]);
      i += 1;
      continue;
    }
    const start = i;
    const startPx = px;
    const hunkIndex = rows[i].hunkIndex;
    let regionKind: ChangeKind = kind;
    px += flatRowHeight(rows[i]);
    i += 1;
    while (i < rows.length) {
      const next = changeKindOfRow(rows[i]);
      if (!next) break;
      if (next !== regionKind) regionKind = 'mixed';
      px += flatRowHeight(rows[i]);
      i += 1;
    }
    regions.push({ start, end: i, kind: regionKind, hunkIndex, startPx, endPx: px });
  }
  return regions;
}

export interface ChangeBlock {
  fraction: number;
  kind: ChangeKind | 'context' | 'header';
  hunkIndex: number;
}

/** Contiguous change runs — fractions use FlatDiff pixel height (Expand / EOF included). */
export function changeBlocks(
  diff: FileDiff,
  view: DiffViewMode,
  newLineCount?: number | null,
  gaps?: readonly ExpansionRow[] | null,
): ChangeBlock[] {
  const rows = buildFlatDiff(diff, view, newLineCount, gaps);
  const total = Math.max(flatRowsHeight(rows), 1);
  return changeRegions(diff, view, newLineCount, gaps).map((region) => ({
    fraction: region.startPx / total,
    kind: region.kind,
    hunkIndex: region.hunkIndex,
  }));
}

/** DiffLine refs in the N/P change region — changed lines only. */
export function changeRegionLines(
  diff: FileDiff,
  view: DiffViewMode,
  index: number,
  newLineCount?: number | null,
  gaps?: readonly ExpansionRow[] | null,
): Set<DiffLine> {
  const out = new Set<DiffLine>();
  const rows = buildFlatDiff(diff, view, newLineCount, gaps);
  const region = changeRegions(diff, view, newLineCount, gaps)[index];
  if (!region) return out;
  for (let i = region.start; i < region.end; i++) {
    const row = rows[i];
    if (row.kind === 'line' && row.line.kind !== 'context') out.add(row.line);
    if (row.kind === 'pair') {
      if (row.left && row.left.kind !== 'context') out.add(row.left);
      if (row.right && row.right.kind !== 'context') out.add(row.right);
    }
  }
  return out;
}

export function flatDiffExtent(
  diff: FileDiff,
  view: DiffViewMode,
  newLineCount?: number | null,
  gaps?: readonly ExpansionRow[] | null,
): { rows: FlatRow[]; totalPx: number } {
  const rows = buildFlatDiff(diff, view, newLineCount, gaps);
  return { rows, totalPx: Math.max(flatRowsHeight(rows), 1) };
}
