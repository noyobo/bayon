import type { DiffLine } from '@bayon/core';
import { useLayoutEffect, useRef } from 'react';
import { createViewSession } from '@/features/file-view/viewSession';
import { wrappedFlatRowHeight } from '../layout/diffMeasure';
import { buildRowLayout, type DiffRowLayout } from '../layout/rowLayout';
import { changeRegionsFromRows, type FlatRow, flatRowHeight } from '../model/flatDiff';

export type ReadingAnchor = { side: 'old' | 'new'; line: number; fraction: number };
const positions = createViewSession<ReadingAnchor>();
const activeFiles = new WeakMap<HTMLElement, string>();

function identifier(row: FlatRow, side?: 'old' | 'new'): Omit<ReadingAnchor, 'fraction'> | null {
  const line: DiffLine | null =
    row.kind === 'line'
      ? row.line
      : row.kind === 'pair'
        ? side === 'old'
          ? row.left
          : (row.right ?? row.left)
        : null;
  if (!line) return null;
  if (side) {
    const number = side === 'old' ? line.oldLineNo : line.newLineNo;
    return number == null ? null : { side, line: number };
  }
  if (line.newLineNo != null) return { side: 'new', line: line.newLineNo };
  return line.oldLineNo != null ? { side: 'old', line: line.oldLineNo } : null;
}

export function readingAnchor(
  rows: readonly FlatRow[],
  top: number,
  heightOf = flatRowHeight,
): ReadingAnchor | null {
  let y = 0;
  for (const row of rows) {
    const height = heightOf(row);
    const id = identifier(row);
    if (id && y + height > top) return { ...id, fraction: (top - y) / height };
    y += height;
  }
  return null;
}

export function readingOffset(
  rows: readonly FlatRow[],
  anchor: ReadingAnchor,
  heightOf = flatRowHeight,
): number {
  let y = 0;
  let best = 0;
  let distance = Infinity;
  for (const row of rows) {
    const height = heightOf(row);
    const id = identifier(row, anchor.side);
    if (id?.side === anchor.side && Math.abs(id.line - anchor.line) < distance) {
      distance = Math.abs(id.line - anchor.line);
      best = y + anchor.fraction * height;
      if (distance === 0) return best;
    }
    y += height;
  }
  return best;
}

export function hasDiffReadingPosition(key: string): boolean {
  return positions.has(key);
}

export function useDiffReadingPosition(
  key: string | undefined,
  rows: readonly FlatRow[],
  contentRef: React.RefObject<HTMLDivElement>,
  viewportRef: React.RefObject<HTMLDivElement> | undefined,
  wrap: boolean,
  width: number,
) {
  const previousLayout = useRef<string | null>(null);
  const rememberOnUnmount = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    rememberOnUnmount.current = null;
    const content = contentRef.current;
    const root = viewportRef?.current ?? content;
    if (!key || !content || !root || rows.length === 0) return;
    const heightOf = (row: FlatRow) =>
      wrap ? wrappedFlatRowHeight(row, width) : flatRowHeight(row);
    const origin = () =>
      viewportRef
        ? content.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop
        : 0;
    const layout = JSON.stringify([
      key,
      wrap ? width : 0,
      rows.map((row) => [row.kind, identifier(row), heightOf(row)]),
    ]);
    const changedLayout = previousLayout.current !== layout;
    previousLayout.current = layout;
    const saved = positions.get(key);
    if (changedLayout && saved && (!viewportRef || activeFiles.get(root) === key)) {
      root.scrollTop = origin() + readingOffset(rows, saved, heightOf);
    }
    const total = rows.reduce((n, row) => n + heightOf(row), 0);
    const remember = () => {
      const top = root.scrollTop - origin();
      if (viewportRef && (top < 0 || top >= total)) return;
      const anchor = readingAnchor(rows, top, heightOf);
      if (!anchor) return;
      activeFiles.set(root, key);
      positions.set(key, anchor);
    };
    rememberOnUnmount.current = () => {
      if (activeFiles.get(root) === key) remember();
    };
    if (changedLayout) remember();
    root.addEventListener('scroll', remember, { passive: true });
    return () => {
      root.removeEventListener('scroll', remember);
    };
  }, [key, rows, contentRef, viewportRef, wrap, width]);
  useLayoutEffect(
    () => () => {
      // Capture before expansion remounts the view, even if the browser has not
      // delivered its latest scroll event. Ordinary repaints do not resave it.
      rememberOnUnmount.current?.();
    },
    [key, contentRef, viewportRef],
  );
}

export function changeOffsets(rows: readonly FlatRow[], heightOf = flatRowHeight): number[] {
  const layout = buildRowLayout(rows, heightOf);
  return changeRegionsFromRows(rows).map((region) => layout.items[region.start].start);
}

export function useDiffChangeOffsets(
  rows: readonly FlatRow[],
  wrap: boolean,
  width: number,
  onOffsets?: (offsets: number[]) => void,
  layout?: DiffRowLayout,
) {
  useLayoutEffect(() => {
    onOffsets?.(
      layout
        ? changeRegionsFromRows(rows).map((region) => layout.items[region.start].start)
        : changeOffsets(rows, wrap ? (row) => wrappedFlatRowHeight(row, width) : flatRowHeight),
    );
  }, [rows, wrap, width, onOffsets, layout]);
}
