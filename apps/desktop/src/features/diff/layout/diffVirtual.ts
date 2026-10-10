import { elementScroll, observeElementOffset, useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createViewSession } from '@/features/file-view/viewSession';
import { diffRowKey, type FlatRow, flatRowHeight, type SplitFlatRow } from '../model/flatDiff';
import { DIFF_STACK_LAYOUT_EVENT, stackedViewport } from '../multiDiffScroll';
import { wrappedFlatRowHeight } from './diffMeasure';
import { buildRowLayout, type DiffRowLayout } from './rowLayout';
import { LINE_H } from './rowMetrics';

export interface DiffVirtualItem {
  key: React.Key;
  index: number;
  start: number;
  size: number;
}

// ponytail: Eagerly paint small split diffs so dynamic expansion cannot outrun the
// virtualizer; raise this only after profiling the doubled left/right DOM cost.
export const EAGER_SPLIT_ROW_LIMIT = 200;

export function materializeRows(rows: SplitFlatRow[]): DiffVirtualItem[] {
  return buildRowLayout(rows).items;
}

function observeDiffScrollRect(
  instance: { scrollElement: Element | Window | null },
  cb: (rect: { width: number; height: number }) => void,
): void | (() => void) {
  const element = instance.scrollElement;
  if (!(element instanceof HTMLElement)) return;
  const fire = () => {
    const width = element.clientWidth;
    const height = element.clientHeight;
    if (width === 0 || height === 0) return;
    cb({ width, height });
  };
  fire();
  const ro = new ResizeObserver(fire);
  ro.observe(element);
  const raf = requestAnimationFrame(fire);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
  };
}

/** Section geometry changes when another file folds or its wrapped lines grow. */
function observeStackedViewport(
  root: HTMLDivElement,
  contentRef: React.RefObject<HTMLDivElement>,
  cb: (viewport: { offset: number; height: number; width: number }) => void,
): () => void {
  const update = () => {
    const content = contentRef.current;
    if (!content) return;
    const rootTop = root.getBoundingClientRect().top + root.clientTop;
    const bounds = content.getBoundingClientRect();
    cb({
      ...stackedViewport(rootTop, root.clientHeight, bounds.top, bounds.height),
      width: content.clientWidth || root.clientWidth,
    });
  };
  update();
  const raf = requestAnimationFrame(update);
  root.addEventListener('scroll', update, { passive: true });
  root.addEventListener(DIFF_STACK_LAYOUT_EVENT, update);
  return () => {
    cancelAnimationFrame(raf);
    root.removeEventListener('scroll', update);
    root.removeEventListener(DIFF_STACK_LAYOUT_EVENT, update);
  };
}

interface DiffVirtualRange {
  startIndex: number;
  endIndex: number;
  overscan: number;
  count: number;
}

/** Expand chrome always paints, so a click target never scrolls out of the window. */
export function diffRangeExtractor(rows: FlatRow[], range: DiffVirtualRange): number[] {
  const indexes = new Set<number>();
  const start = Math.max(0, range.startIndex - range.overscan);
  const end = Math.min(range.count - 1, range.endIndex + range.overscan);
  for (let index = start; index <= end; index++) indexes.add(index);
  rows.forEach((row, index) => {
    if (row.kind === 'expand' || (row.kind === 'header' && row.buttons)) indexes.add(index);
  });
  return [...indexes].sort((a, b) => a - b);
}

export function useDiffVirtualizer(
  rows: FlatRow[],
  scrollRef: React.RefObject<HTMLDivElement>,
  wrap = false,
  textWidth = 0,
  viewportRef?: React.RefObject<HTMLDivElement>,
  layout?: DiffRowLayout,
) {
  // The scrollport is already the dock (the empty state filled it). A 1px
  // initial rect paints nothing, then the real size arrives and the view jumps.
  const el = (viewportRef ?? scrollRef).current;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => (viewportRef ?? scrollRef).current,
    estimateSize: (index) => {
      if (layout) return layout.items[index]?.size ?? LINE_H;
      const row = rows[index];
      if (!row) return LINE_H;
      return wrap ? wrappedFlatRowHeight(row, textWidth) : flatRowHeight(row);
    },
    getItemKey: (index) => diffRowKey(rows[index], index),
    rangeExtractor: (range) => diffRangeExtractor(rows, range),
    overscan: 8,
    // Expansion remounts the painter while retaining its scrollport. Begin at
    // the live offset instead of writing the virtualizer's default zero to it.
    initialOffset: () => (viewportRef ? 0 : (scrollRef.current?.scrollTop ?? 0)),
    initialRect:
      el && el.clientWidth > 0 && el.clientHeight > 0
        ? { width: el.clientWidth, height: el.clientHeight }
        : { width: 960, height: 720 },
    observeElementRect: (instance, cb) => {
      if (!viewportRef) return observeDiffScrollRect(instance, cb);
      const root = instance.scrollElement;
      if (!root) return;
      return observeStackedViewport(root, scrollRef, ({ width, height }) => cb({ width, height }));
    },
    observeElementOffset: (instance, cb) => {
      if (!viewportRef) return observeElementOffset(instance, cb);
      const root = instance.scrollElement;
      if (!root) return;
      return observeStackedViewport(root, scrollRef, ({ offset }) => cb(offset, false));
    },
    // Only the stack moves its scroll position. A section must never scroll on mount or measure.
    scrollToFn: viewportRef ? () => {} : elementScroll,
  });
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rows, wrap, textWidth]);
  return virtualizer;
}

export const panControllers = new WeakMap<HTMLElement, (dx: number) => void>();

const horizontalPositions = createViewSession<number>();

export function useHorizontalPan(
  panes: React.RefObject<HTMLDivElement>[],
  width: number,
  onX: (x: number) => void,
  readingKey?: string,
) {
  const x = useRef(readingKey ? (horizontalPositions.get(readingKey) ?? 0) : 0);
  const onXRef = useRef(onX);
  onXRef.current = onX;
  const panesRef = useRef(panes);
  panesRef.current = panes;
  useEffect(() => {
    if (readingKey && width > 0) x.current = horizontalPositions.get(readingKey) ?? 0;
    let raf = 0;
    const maxX = () => {
      const pane = panesRef.current.find((p) => p.current)?.current;
      if (!pane) return 0;
      return Math.max(0, width - pane.clientWidth);
    };
    const apply = () => {
      raf = 0;
      x.current = Math.min(x.current, maxX());
      onXRef.current(x.current);
    };
    const remember = () => {
      if (!readingKey || width === 0) return;
      horizontalPositions.set(readingKey, x.current);
    };
    const panBy = (dx: number) => {
      x.current = Math.min(Math.max(0, x.current + dx), maxX());
      apply();
      remember();
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
      const next = Math.min(Math.max(0, x.current + dx), maxX());
      e.preventDefault();
      if (next === x.current) return;
      x.current = next;
      remember();
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const els = panesRef.current.flatMap((p) => (p.current ? [p.current] : []));
    for (const el of els) {
      el.addEventListener('wheel', onWheel, { passive: false });
      panControllers.set(el, panBy);
    }
    apply();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      for (const el of els) {
        el.removeEventListener('wheel', onWheel);
        panControllers.delete(el);
      }
    };
  }, [width, readingKey]);
}

export function usePaneWidth(pane: React.RefObject<HTMLDivElement>) {
  const [w, setW] = useState(960);
  useLayoutEffect(() => {
    const el = pane.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setW(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pane]);
  return w;
}
