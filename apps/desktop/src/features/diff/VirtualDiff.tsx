import type { DiffLine, FileDiff } from '@bayon/core';
import { cn, Hint, overlayTint } from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDownFromLine, ArrowUpFromLine, ListChevronsUpDown } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { displayLineContent, MONO_CHAR_W, windowedLineContent } from '@/shared/highlight';
import {
  DiffGutter,
  eofRule,
  frameStyle,
  HEADER_H,
  hunkHeaderTextClass,
  hunkRule,
  LINE_H,
  placedRow,
} from './diffRow';
import { useStableSelection } from './diffSelection';
import { CodeLine, lineBg, pairHunkLines, type SearchRanges } from './diffShared';
import {
  attachesToHunkHeader,
  type ExpandButton,
  type ExpansionKind,
  expandClickTarget,
  expansionRows,
  unmodifiedLabel,
} from './textDiffExpansion';

export { HEADER_H, LINE_H } from './diffRow';
/** Expand / unmodified chrome matches hunk header height; stacked long-gap uses two. */
export const EXPAND_H = HEADER_H;
export const EXPAND_BOTH_H = HEADER_H * 2;

function SelectionSentinel({ edge }: { edge: 'start' | 'end' }) {
  return (
    <span
      aria-hidden
      data-diff-sentinel={edge}
      className={cn('diff-sentinel', edge === 'start' ? 'top-0' : 'bottom-0')}
    >
      {'\u00A0'}
    </span>
  );
}
const CHAR_W = MONO_CHAR_W;

export function expandRowHeight(buttons: ExpandButton[]): number {
  return buttons.length > 1 ? EXPAND_BOTH_H : EXPAND_H;
}

export function flatRowHeight(row: FlatRow): number {
  if (row.kind === 'expand') return expandRowHeight(row.buttons);
  if (row.kind === 'header') {
    if (row.buttons?.length) return expandRowHeight(row.buttons);
    return HEADER_H;
  }
  return LINE_H;
}

interface HeaderRow {
  kind: 'header';
  hunkIndex: number;
  header: string;
  buttons?: ExpandButton[];
}
interface LineRow {
  kind: 'line';
  line: DiffLine;
  pair: DiffLine | null;
  hunkIndex: number;
  lineIndex: number;
}
interface PairRow {
  kind: 'pair';
  left: DiffLine | null;
  right: DiffLine | null;
  hunkIndex: number;
}
interface ExpandRow {
  kind: 'expand';
  hunkIndex: number;
  buttons: ExpandButton[];
  hidden: number;
}
interface EofRow {
  kind: 'eof';
  hunkIndex: number;
}
export type FlatRow = HeaderRow | LineRow | PairRow | ExpandRow | EofRow;
export type InlineFlatRow = HeaderRow | LineRow | ExpandRow | EofRow;
export type SplitFlatRow = HeaderRow | PairRow | ExpandRow | EofRow;

export function diffRowKey(row: FlatRow | undefined, index: number): string {
  if (!row) return String(index);
  if (row.kind === 'header') return `h:${row.hunkIndex}:${row.header}`;
  if (row.kind === 'expand') return `e:${row.hunkIndex}:${row.buttons.join(',')}`;
  if (row.kind === 'eof') return `eof:${row.hunkIndex}`;
  if (row.kind === 'line') return `l:${row.hunkIndex}:${row.lineIndex}`;
  return `p:${row.hunkIndex}:${row.left?.oldLineNo ?? 'x'}:${row.right?.newLineNo ?? 'x'}:${row.left?.kind ?? ''}:${row.right?.kind ?? ''}`;
}

/** Remount when mode or Hunk contents change — not when Expand text arrives late. */
export function virtualDiffKey(mode: 'inline' | 'split', diff: FileDiff): string {
  const hunks = diff.hunks.map((hunk) => `${hunk.header}:${hunk.lines.length}`).join('|');
  return `${mode}:${hunks}`;
}

function flattenDiffRows<TRow extends LineRow | PairRow>(
  diff: FileDiff,
  newLineCount: number | null | undefined,
  hunkRows: (hunk: FileDiff['hunks'][number], hunkIndex: number) => TRow[],
): (HeaderRow | ExpandRow | TRow)[] {
  const rows: (HeaderRow | ExpandRow | TRow)[] = [];
  const gaps = newLineCount != null ? expansionRows(diff, newLineCount) : [];
  const gapAt = new Map(gaps.map((g) => [g.at, g]));
  diff.hunks.forEach((hunk, hunkIndex) => {
    const gap = gapAt.get(hunkIndex);
    if (gap && !attachesToHunkHeader(gap.buttons)) {
      rows.push({
        kind: 'expand',
        hunkIndex: gap.hunkIndex,
        buttons: gap.buttons,
        hidden: gap.hidden,
      });
    }
    rows.push({
      kind: 'header',
      hunkIndex,
      header: hunk.header,
      buttons: gap && attachesToHunkHeader(gap.buttons) ? gap.buttons : undefined,
    });
    rows.push(...hunkRows(hunk, hunkIndex));
  });
  const end = gapAt.get(diff.hunks.length);
  if (end) {
    rows.push({
      kind: 'expand',
      hunkIndex: end.hunkIndex,
      buttons: end.buttons,
      hidden: end.hidden,
    });
  }
  return rows;
}

function appendEofRow(
  rows: (InlineFlatRow | SplitFlatRow)[],
  diff: FileDiff,
  newLineCount?: number | null,
): void {
  if (isDiffFullyExpanded(diff, newLineCount)) {
    rows.push({ kind: 'eof', hunkIndex: diff.hunks.length - 1 });
  }
}

export function isDiffFullyExpanded(diff: FileDiff, newLineCount?: number | null): boolean {
  if (diff.isBinary || diff.isImage || diff.hunks.length === 0) return false;
  // New and deleted diffs are the whole file. A short or fully expanded edit is
  // whole when the last hunk already reaches the known line count.
  if (diff.status === 'new' || diff.status === 'deleted') return true;
  const last = diff.hunks.at(-1);
  return !!(newLineCount != null && last && last.newStart + last.newLines - 1 >= newLineCount);
}

export function flattenInlineDiff(diff: FileDiff, newLineCount?: number | null): InlineFlatRow[] {
  const rows: InlineFlatRow[] = flattenDiffRows(diff, newLineCount, (hunk, hunkIndex) => {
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
  });
  appendEofRow(rows, diff, newLineCount);
  return rows;
}

export function flattenSplitDiff(diff: FileDiff, newLineCount?: number | null): SplitFlatRow[] {
  const rows: SplitFlatRow[] = flattenDiffRows(diff, newLineCount, (hunk, hunkIndex) =>
    pairHunkLines(hunk).map(
      (pair): PairRow => ({
        kind: 'pair',
        left: pair.left,
        right: pair.right,
        hunkIndex,
      }),
    ),
  );
  appendEofRow(rows, diff, newLineCount);
  return rows;
}

function visualLength(content: string): number {
  const text = displayLineContent(content);
  let extra = 0;
  for (let i = 0; i < text.length; i++) if (text[i] === '\t') extra += 3;
  return text.length + extra;
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
let measureFont: string | undefined;

function resolveMeasureFont(ctx: CanvasRenderingContext2D): string {
  ctx.font = '10px serif';
  const sentinel = ctx.font;
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim();
  const candidates = [
    family ? `12px ${family}` : '',
    '12px "JetBrains Mono", monospace',
    '12px monospace',
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    ctx.font = candidate;
    if (ctx.font !== sentinel) return ctx.font;
  }
  return ctx.font;
}

export function measureWidth(content: string): number {
  if (measureCtx === undefined) {
    measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) measureFont = resolveMeasureFont(measureCtx);
  }
  if (!measureCtx) return visualLength(content) * CHAR_W;
  if (measureFont) measureCtx.font = measureFont;
  return measureCtx.measureText(displayLineContent(content).replace(/\t/g, '    ')).width;
}

const MEASURE_CANDIDATES = 20;

function contentWidth(lines: Iterable<string>): number {
  const top: { content: string; est: number }[] = [];
  for (const content of lines) {
    const est = visualLength(content);
    if (top.length === MEASURE_CANDIDATES && est <= top[top.length - 1].est) continue;
    let i = top.length;
    while (i > 0 && top[i - 1].est < est) i--;
    top.splice(i, 0, { content, est });
    if (top.length > MEASURE_CANDIDATES) top.pop();
  }
  let max = 30 * CHAR_W;
  for (const c of top) max = Math.max(max, measureWidth(c.content));
  return Math.ceil(max) + 32;
}

function* rowContents(rows: FlatRow[]): Iterable<string> {
  for (const row of rows) {
    if (row.kind === 'line') {
      yield row.line.content;
    } else if (row.kind === 'pair') {
      if (row.left) yield row.left.content;
      if (row.right) yield row.right.content;
    }
  }
}

const ROW_W: React.CSSProperties = { width: '100%', overflow: 'hidden' };

function marker(kind: DiffLine['kind']): { char: string; cls: string } {
  if (kind === 'addition') return { char: '+', cls: 'text-success' };
  if (kind === 'deletion') return { char: '−', cls: 'text-danger' };
  return { char: '', cls: '' };
}

export interface LineMenuInfo {
  line: DiffLine;
  side?: 'old' | 'new';
}

interface CommonProps<TRow extends FlatRow = FlatRow> {
  rows: TRow[];
  language: string | null;
  useWordDiff: boolean;
  scrollRef: React.RefObject<HTMLDivElement>;
  hunkActions?: (hunkIndex: number) => React.ReactNode;
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  hoverHunk?: number | null;
  flashLines?: Set<DiffLine> | null;
  commentEpoch?: number;
  /** Neighbor below draws a top rule — drop last chrome bottom only when content fills. */
  closeBottom?: boolean;
}

const EXPAND_LABEL: Record<ExpandButton, string> = {
  up: 'Expand Up',
  down: 'Expand Down',
  all: 'Expand All',
};

function ExpandIcon({ button }: { button: ExpandButton }) {
  if (button === 'down') return <ArrowDownFromLine className="size-3" />;
  if (button === 'up') return <ArrowUpFromLine className="size-3" />;
  return <ListChevronsUpDown className="size-3" />;
}

export function ExpandBar({
  hunkIndex,
  buttons,
  onExpand,
  labeled = true,
}: {
  hunkIndex: number;
  buttons: ExpandButton[];
  onExpand: (hunkIndex: number, kind: ExpansionKind) => void;
  labeled?: boolean;
}) {
  return (
    <div className="flex h-full w-10 shrink-0 select-none flex-col bg-transparent">
      {buttons.map((button, i) => {
        const label = EXPAND_LABEL[button];
        const handle = () => {
          const target = expandClickTarget(hunkIndex, button, buttons);
          onExpand(target.hunkIndex, target.kind);
        };
        const control = (
          <button
            type="button"
            aria-label={labeled ? label : undefined}
            aria-hidden={labeled ? undefined : true}
            tabIndex={labeled ? undefined : -1}
            onClick={handle}
            className={cn(
              // Hover wash insets 1px so the row's top/bottom hairlines stay visible.
              'relative flex h-full min-h-0 w-full flex-1 items-center justify-center text-faint hover:text-muted',
              "hover:before:pointer-events-none hover:before:absolute hover:before:inset-x-0 hover:before:top-px hover:before:bottom-px hover:before:bg-surface-overlay hover:before:content-['']",
              i < buttons.length - 1 && 'border-b border-border-subtle',
            )}
          >
            <span className="relative z-[1]">
              <ExpandIcon button={button} />
            </span>
          </button>
        );
        return labeled ? (
          <Hint
            key={button}
            label={label}
            side="right"
            triggerClassName="flex h-full min-h-0 w-full flex-1"
          >
            {control}
          </Hint>
        ) : (
          <Fragment key={button}>{control}</Fragment>
        );
      })}
    </div>
  );
}

function ExpandCaption({ hidden }: { hidden: number }) {
  return (
    <div className="flex h-full items-center px-3 font-mono text-[10px] leading-5 text-faint">
      {unmodifiedLabel(hidden)}
    </div>
  );
}

function rowFlashed(row: FlatRow, flashLines?: Set<DiffLine> | null): boolean {
  if (!flashLines?.size) return false;
  if (row.kind === 'line') return flashLines.has(row.line);
  if (row.kind === 'pair') {
    return (!!row.left && flashLines.has(row.left)) || (!!row.right && flashLines.has(row.right));
  }
  return false;
}

function rowShell(
  row: FlatRow,
  hoverHunk: number | null,
  flashLines?: Set<DiffLine> | null,
  flushTop = false,
  flushBottom = false,
): string {
  const tint = overlayTint(
    !!((row.kind !== 'expand' && row.hunkIndex === hoverHunk) || rowFlashed(row, flashLines)),
  );
  if (row.kind === 'header' || row.kind === 'expand')
    return cn(hunkRule(flushTop, flushBottom), tint);
  if (row.kind === 'eof') return eofRule(flushBottom);
  if (row.kind === 'line') return cn(lineBg(row.line.kind), tint);
  return tint;
}

function rowSize(row: FlatRow): number {
  return flatRowHeight(row);
}

interface DiffVirtualItem {
  key: React.Key;
  index: number;
  start: number;
  size: number;
}

// ponytail: Eagerly paint small split diffs so dynamic expansion cannot outrun the
// virtualizer; raise this only after profiling the doubled left/right DOM cost.
const EAGER_SPLIT_ROW_LIMIT = 200;

function materializeRows(rows: SplitFlatRow[]): DiffVirtualItem[] {
  let start = 0;
  return rows.map((row, index) => {
    const size = rowSize(row);
    const item = { key: diffRowKey(row, index), index, start, size };
    start += size;
    return item;
  });
}

export function flatRowsHeight(rows: FlatRow[]): number {
  let n = 0;
  for (const row of rows) n += rowSize(row);
  return n;
}

function rangeRect(
  container: HTMLElement,
  start: number,
  end: number,
): { left: number; width: number; top: number; height: number } | null {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const next = offset + node.length;
    if (!startNode && start < next) {
      startNode = node;
      startOffset = start - offset;
    }
    if (startNode && end <= next) {
      endNode = node;
      endOffset = end - offset;
      break;
    }
    offset = next;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, Math.max(0, startOffset));
  range.setEnd(endNode, Math.max(0, endOffset));
  const rect = range.getBoundingClientRect();
  const base = container.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    left: rect.left - base.left,
    width: rect.width,
    top: rect.top - base.top,
    height: rect.height,
  };
}

interface MarkRect {
  left: number;
  width: number;
  top: number;
  height: number;
  current: boolean;
}

function LineContent({
  line,
  search,
  children,
}: {
  line: DiffLine;
  search?: SearchRanges;
  children: React.ReactNode;
}) {
  const ranges = search?.get(line);
  const ref = useRef<HTMLDivElement>(null!);
  const [marks, setMarks] = useState<MarkRect[]>([]);

  useLayoutEffect(() => {
    if (!ranges || !ref.current) {
      setMarks((m) => (m.length > 0 ? [] : m));
      return;
    }
    const out: MarkRect[] = [];
    for (const r of ranges) {
      const rect = rangeRect(ref.current, r.start, r.end);
      if (rect) out.push({ ...rect, current: r.current });
    }
    setMarks(out);
  }, [ranges, line]);

  return (
    <div ref={ref} className="relative px-2">
      {marks.map((m, i) => (
        <span
          key={i}
          data-search-mark={m.current ? 'current' : 'match'}
          className={cn(
            'pointer-events-none absolute rounded-sm',
            m.current ? 'bg-primary/50 ring-1 ring-primary' : 'bg-primary/25',
          )}
          style={{ left: m.left, width: Math.max(3, m.width), top: m.top, height: m.height }}
        />
      ))}
      {children}
    </div>
  );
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

interface DiffVirtualRange {
  startIndex: number;
  endIndex: number;
  overscan: number;
  count: number;
}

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

function useDiffVirtualizer(rows: FlatRow[], scrollRef: React.RefObject<HTMLDivElement>) {
  // The scrollport is already the dock (the empty state filled it). A 1px
  // initial rect paints nothing, then the real size arrives and the view jumps.
  const el = scrollRef.current;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const row = rows[index];
      return row ? rowSize(row) : LINE_H;
    },
    getItemKey: (index) => diffRowKey(rows[index], index),
    rangeExtractor: (range) => diffRangeExtractor(rows, range),
    overscan: 8,
    initialRect:
      el && el.clientWidth > 0 && el.clientHeight > 0
        ? { width: el.clientWidth, height: el.clientHeight }
        : { width: 960, height: 720 },
    observeElementRect: observeDiffScrollRect,
  });
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rows]);
  return virtualizer;
}

export const panControllers = new WeakMap<HTMLElement, (dx: number) => void>();

function useHorizontalPan(
  panes: React.RefObject<HTMLDivElement>[],
  width: number,
  onX: (x: number) => void,
) {
  const x = useRef(0);
  const onXRef = useRef(onX);
  onXRef.current = onX;
  const panesRef = useRef(panes);
  panesRef.current = panes;
  useEffect(() => {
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
    const panBy = (dx: number) => {
      x.current = Math.min(Math.max(0, x.current + dx), maxX());
      apply();
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
      const next = Math.min(Math.max(0, x.current + dx), maxX());
      e.preventDefault();
      if (next === x.current) return;
      x.current = next;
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
  }, [width]);
}

function usePaneWidth(pane: React.RefObject<HTMLDivElement>) {
  const [w, setW] = useState(960);
  useLayoutEffect(() => {
    const el = pane.current;
    if (!el) return;
    const update = () => setW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pane]);
  return w;
}

function HeaderContent({
  header,
  hunkIndex,
  hunkActions,
}: {
  header: string;
  hunkIndex: number;
  hunkActions?: (hunkIndex: number) => React.ReactNode;
}) {
  return (
    <div className="flex h-full w-full max-w-full items-center gap-2 px-3">
      <span className={hunkHeaderTextClass}>{header}</span>
      {hunkActions?.(hunkIndex)}
    </div>
  );
}

/** First FlatDiff / wrap chrome row — no top hairline under the file header. */
export function isChromeFlushTop(index: number): boolean {
  return index === 0;
}

// 'use no memo': the compiler caches getVirtualItems() on the stable virtualizer,
// so a long file stays on the first window (~viewport + overscan).
export function VirtualInlineDiffView({
  rows,
  language,
  useWordDiff,
  scrollRef,
  hunkActions,
  onLineContextMenu,
  search,
  onExpand,
  hoverHunk = null,
  flashLines = null,
  commentEpoch,
  closeBottom = false,
}: CommonProps<InlineFlatRow>) {
  'use no memo';
  const virtualizer = useDiffVirtualizer(rows, scrollRef);
  const items = virtualizer.getVirtualItems();
  const total = Math.max(virtualizer.getTotalSize(), flatRowsHeight(rows));

  const width = contentWidth(rowContents(rows));

  const paneRef = useRef<HTMLDivElement>(null!);
  const layerRef = useRef<HTMLDivElement>(null!);
  const panes = [paneRef];
  const [panX, setPanX] = useState(0);
  const viewW = usePaneWidth(paneRef);
  useHorizontalPan(panes, width, setPanX);
  const paintOf = (content: string) => windowedLineContent(content, panX, viewW);
  useStableSelection(rows, scrollRef);

  return (
    <div className="flex items-start" style={frameStyle(total)} data-diff-content-h={total}>
      <div
        className="relative w-[104px] shrink-0 border-r border-border-subtle bg-surface"
        style={{ height: total }}
      >
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          return (
            <div
              key={item.key}
              className={cn(
                'absolute left-0 flex w-full',
                rowShell(
                  row,
                  hoverHunk,
                  flashLines,
                  isChromeFlushTop(item.index),
                  closeBottom && item.index === rows.length - 1,
                ),
              )}
              style={placedRow(item.start, item.size)}
            >
              {row.kind === 'line' && (
                <Fragment>
                  <DiffGutter
                    text={row.line.oldLineNo?.toString() ?? ''}
                    className="border-r border-border-subtle"
                  />
                  <DiffGutter
                    text={row.line.newLineNo?.toString() ?? ''}
                    className="border-r border-border-subtle"
                  />
                  <span
                    className={cn(
                      'w-6 text-center font-mono text-xs leading-5',
                      marker(row.line.kind).cls,
                    )}
                  >
                    {marker(row.line.kind).char}
                  </span>
                </Fragment>
              )}
              {row.kind === 'eof' && (
                <Fragment>
                  <DiffGutter text="EOF" className="border-r border-border-subtle" />
                  <DiffGutter text="EOF" className="border-r border-border-subtle" />
                </Fragment>
              )}
              {row.kind === 'header' && row.buttons && onExpand && (
                <ExpandBar hunkIndex={row.hunkIndex} buttons={row.buttons} onExpand={onExpand} />
              )}
              {row.kind === 'expand' && onExpand && (
                <ExpandBar hunkIndex={row.hunkIndex} buttons={row.buttons} onExpand={onExpand} />
              )}
            </div>
          );
        })}
      </div>

      <div
        ref={paneRef}
        data-diff-pane="new"
        className="relative min-w-0 flex-1 cursor-text overflow-hidden"
        style={{ height: total }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {items.map((item) => {
            const row = rows[item.index];
            if (!row) return null;
            return (
              <div
                key={item.key}
                className={cn(
                  'absolute left-0 w-full',
                  rowShell(
                    row,
                    hoverHunk,
                    flashLines,
                    isChromeFlushTop(item.index),
                    closeBottom && item.index === rows.length - 1,
                  ),
                )}
                style={placedRow(item.start, item.size)}
              />
            );
          })}
        </div>
        <div
          ref={layerRef}
          data-diff-layer
          className="absolute inset-y-0 left-0"
          style={{ width: '100%', minWidth: '100%', tabSize: 4 }}
        >
          <SelectionSentinel edge="start" />
          {items.map((item) => {
            const row = rows[item.index];
            if (!row || row.kind !== 'line') return null;
            return (
              <div
                key={item.key}
                data-diff-row={item.index}
                className="absolute left-0"
                style={{
                  ...placedRow(item.start, item.size),
                  ...ROW_W,
                }}
                onContextMenu={
                  onLineContextMenu ? (e) => onLineContextMenu(e, { line: row.line }) : undefined
                }
              >
                <LineContent line={row.line} search={search}>
                  <CodeLine
                    line={row.line}
                    pair={row.pair}
                    language={language}
                    useWordDiff={useWordDiff}
                    side={row.line.kind === 'deletion' ? 'old' : 'new'}
                    wrap={false}
                    commentEpoch={commentEpoch}
                    paint={paintOf(row.line.content)}
                  />
                </LineContent>
              </div>
            );
          })}
          <SelectionSentinel edge="end" />
        </div>
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          if (row.kind === 'header') {
            return (
              <div
                key={item.key}
                className={cn('absolute left-0 w-full', overlayTint(row.hunkIndex === hoverHunk))}
                style={placedRow(item.start, item.size)}
              >
                <HeaderContent
                  header={row.header}
                  hunkIndex={row.hunkIndex}
                  hunkActions={hunkActions}
                />
              </div>
            );
          }
          if (row.kind === 'expand') {
            return (
              <div
                key={item.key}
                className="absolute left-0 w-full"
                style={placedRow(item.start, item.size)}
              >
                <ExpandCaption hidden={row.hidden} />
              </div>
            );
          }
          return null;
        })}
      </div>
    </div>
  );
}

function SplitHalf({
  rows,
  items,
  total,
  side,
  language,
  useWordDiff,
  hunkActions,
  onLineContextMenu,
  paneRef,
  layerRef,
  search,
  onExpand,
  hoverHunk = null,
  flashLines = null,
  commentEpoch,
  paintOf,
  closeBottom = false,
}: CommonProps<SplitFlatRow> & {
  items: DiffVirtualItem[];
  total: number;
  side: 'old' | 'new';
  paneRef: React.RefObject<HTMLDivElement>;
  layerRef: React.RefObject<HTMLDivElement>;
  paintOf: (content: string) => string;
}) {
  const bgOf = (row: FlatRow, flushTop = false, flushBottom = false): string => {
    const hovered = row.kind !== 'expand' && row.hunkIndex === hoverHunk;
    const line = row.kind === 'pair' ? (side === 'old' ? row.left : row.right) : null;
    const flashed = !!line && !!flashLines?.has(line);
    const tint = overlayTint(
      !!(
        (hovered || flashed) &&
        (row.kind === 'header'
          ? side === 'old' && hovered
          : !!line && line.kind === (side === 'old' ? 'deletion' : 'addition'))
      ),
    );
    if (row.kind === 'header' || row.kind === 'expand')
      return cn(hunkRule(flushTop, flushBottom), tint);
    if (row.kind === 'eof') return eofRule(flushBottom);
    if (row.kind !== 'pair') return tint;
    if (!line) return 'bg-surface-raised';
    return cn(
      lineBg(line.kind === 'context' ? 'context' : side === 'old' ? 'deletion' : 'addition'),
      tint,
    );
  };
  const ruled = (row: FlatRow, index: number) =>
    bgOf(row, isChromeFlushTop(index), closeBottom && index === rows.length - 1);

  return (
    <div
      className={cn(
        'flex w-1/2 min-w-0 items-start',
        side === 'old' && 'border-r border-border-subtle',
      )}
    >
      <div
        className="relative w-10 shrink-0 border-r border-border-subtle bg-surface"
        style={{ height: total }}
      >
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          const line = row.kind === 'pair' ? (side === 'old' ? row.left : row.right) : null;
          return (
            <div
              key={item.key}
              className={cn('absolute left-0 w-full', ruled(row, item.index))}
              style={placedRow(item.start, item.size)}
            >
              {line && (
                <DiffGutter
                  text={(side === 'old' ? line.oldLineNo : line.newLineNo)?.toString() ?? ''}
                />
              )}
              {row.kind === 'eof' && <DiffGutter text="EOF" />}
              {row.kind === 'header' && row.buttons && onExpand && (
                <ExpandBar
                  hunkIndex={row.hunkIndex}
                  buttons={row.buttons}
                  onExpand={onExpand}
                  labeled={side === 'old'}
                />
              )}
              {row.kind === 'expand' && onExpand && (
                <ExpandBar
                  hunkIndex={row.hunkIndex}
                  buttons={row.buttons}
                  onExpand={onExpand}
                  labeled={side === 'old'}
                />
              )}
            </div>
          );
        })}
      </div>
      <div
        ref={paneRef}
        data-diff-pane={side}
        className="relative min-w-0 flex-1 cursor-text overflow-hidden"
        style={{ height: total }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {items.map((item) => {
            const row = rows[item.index];
            if (!row) return null;
            return (
              <div
                key={item.key}
                className={cn('absolute left-0 w-full', ruled(row, item.index))}
                style={placedRow(item.start, item.size)}
              />
            );
          })}
        </div>
        <div
          ref={layerRef}
          data-diff-layer
          className="absolute inset-y-0 left-0"
          style={{ width: '100%', minWidth: '100%', tabSize: 4 }}
        >
          <SelectionSentinel edge="start" />
          {items.map((item) => {
            const row = rows[item.index];
            if (!row) return null;
            const line = row.kind === 'pair' ? (side === 'old' ? row.left : row.right) : null;
            if (!line) return null;
            return (
              <div
                key={item.key}
                data-diff-row={item.index}
                className="absolute left-0"
                style={{
                  ...placedRow(item.start, item.size),
                  ...ROW_W,
                }}
                onContextMenu={
                  onLineContextMenu ? (e) => onLineContextMenu(e, { line, side }) : undefined
                }
              >
                <LineContent line={line} search={search}>
                  <CodeLine
                    line={line}
                    pair={row.kind === 'pair' ? (side === 'old' ? row.right : row.left) : null}
                    language={language}
                    useWordDiff={useWordDiff}
                    side={side}
                    wrap={false}
                    commentEpoch={commentEpoch}
                    paint={paintOf(line.content)}
                  />
                </LineContent>
              </div>
            );
          })}
          <SelectionSentinel edge="end" />
        </div>
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          if (row.kind === 'header') {
            return (
              <div
                key={item.key}
                className={cn(
                  'absolute left-0 w-full',
                  overlayTint(side === 'old' && row.hunkIndex === hoverHunk),
                )}
                style={placedRow(item.start, item.size)}
              >
                {side === 'old' ? (
                  <HeaderContent
                    header={row.header}
                    hunkIndex={row.hunkIndex}
                    hunkActions={hunkActions}
                  />
                ) : null}
              </div>
            );
          }
          if (row.kind === 'expand') {
            return (
              <div
                key={item.key}
                className="absolute left-0 w-full"
                style={placedRow(item.start, item.size)}
              >
                {side === 'old' ? <ExpandCaption hidden={row.hidden} /> : null}
              </div>
            );
          }
          return null;
        })}
      </div>
    </div>
  );
}

// Same opt-out as VirtualInlineDiffView — split is the yarn-delete path.
export function VirtualSplitDiffView(props: CommonProps<SplitFlatRow>) {
  'use no memo';
  const virtualizer = useDiffVirtualizer(props.rows, props.scrollRef);
  const items =
    props.rows.length <= EAGER_SPLIT_ROW_LIMIT
      ? materializeRows(props.rows)
      : virtualizer.getVirtualItems();
  const total = Math.max(virtualizer.getTotalSize(), flatRowsHeight(props.rows));
  const paneL = useRef<HTMLDivElement>(null!);
  const paneR = useRef<HTMLDivElement>(null!);
  const layerL = useRef<HTMLDivElement>(null!);
  const layerR = useRef<HTMLDivElement>(null!);
  const panes = [paneL, paneR];
  const [panX, setPanX] = useState(0);
  const viewW = usePaneWidth(paneL);
  const width = contentWidth(rowContents(props.rows));
  useHorizontalPan(panes, width, setPanX);
  const paintOf = (content: string) => windowedLineContent(content, panX, viewW);
  useStableSelection(props.rows, props.scrollRef);

  return (
    <div className="flex items-start" style={frameStyle(total)} data-diff-content-h={total}>
      <SplitHalf
        {...props}
        items={items}
        total={total}
        side="old"
        paneRef={paneL}
        layerRef={layerL}
        paintOf={paintOf}
      />
      <SplitHalf
        {...props}
        items={items}
        total={total}
        side="new"
        paneRef={paneR}
        layerRef={layerR}
        paintOf={paintOf}
      />
    </div>
  );
}

type VirtualDiffProps = Omit<CommonProps, 'rows'> & {
  diff: FileDiff;
  newLineCount?: number | null;
};

/** Owns flatten + remount key. DiffViewer only passes diff and expansion line count. */
export function VirtualInlineDiff({ diff, newLineCount, ...props }: VirtualDiffProps) {
  return (
    <VirtualInlineDiffView
      key={virtualDiffKey('inline', diff)}
      rows={flattenInlineDiff(diff, newLineCount)}
      {...props}
    />
  );
}

export function VirtualSplitDiff({ diff, newLineCount, ...props }: VirtualDiffProps) {
  return (
    <VirtualSplitDiffView
      key={virtualDiffKey('split', diff)}
      rows={flattenSplitDiff(diff, newLineCount)}
      {...props}
    />
  );
}
