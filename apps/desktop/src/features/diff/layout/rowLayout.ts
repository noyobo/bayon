import { diffRowKey, type FlatRow, flatRowHeight } from '../model/flatDiff';

export interface DiffRowPosition {
  key: string;
  index: number;
  start: number;
  size: number;
}

export interface DiffRowLayout {
  items: DiffRowPosition[];
  total: number;
  heightOf: (row: object) => number;
}

/** One file-relative coordinate table for code, gutters, change bars and navigation. */
export function buildRowLayout(
  rows: readonly FlatRow[],
  heightOf: (row: FlatRow) => number = flatRowHeight,
): DiffRowLayout {
  let total = 0;
  const heights = new Map<object, number>();
  const items = rows.map((row, index) => {
    const size = heightOf(row);
    const item = { key: diffRowKey(row, index), index, start: total, size };
    heights.set(row, size);
    total += size;
    return item;
  });
  return { items, total, heightOf: (row) => heights.get(row) ?? 0 };
}
