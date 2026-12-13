import type { DiffLine, FileDiff } from '@bayon/core';
import { cn, overlayTint } from '@bayon/design-system';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type DesktopHighlightLine, PREFIX_CHAR_WINDOW } from '@/shared/highlight';
import { useDesktopHighlight } from '@/shared/rustHighlight';
import { useDiffChangeOffsets, useDiffReadingPosition } from '../interaction/diffReadingPosition';
import { useStableSelection } from '../interaction/diffSelection';
import { changeBarBlocks } from '../layout/changeBar';
import {
  contentWidth,
  lineWindow,
  paintedCharWindow,
  wrappedFlatRowHeight,
} from '../layout/diffMeasure';
import {
  type DiffVirtualItem,
  EAGER_SPLIT_ROW_LIMIT,
  useDiffVirtualizer,
  useHorizontalPan,
  usePaneWidth,
} from '../layout/diffVirtual';
import { buildRowLayout } from '../layout/rowLayout';
import {
  type ExpandChrome,
  type FlatRow,
  flattenInlineDiff,
  flattenSplitDiff,
  type InlineFlatRow,
  type SplitFlatRow,
} from '../model/flatDiff';
import type { ExpansionKind } from '../model/textDiffExpansion';
import {
  bindExpand,
  ChangeBarBlocks,
  DiffChromeBar,
  DiffHunkHeaderText,
  DiffSpanLabel,
  EofGutterLabel,
  type HunkStage,
  UnmodifiedCaption,
} from './diffChrome';
import { LineContent } from './diffMarks';
import {
  CHROME_BG,
  DiffGutter,
  diffGutterDigits,
  eofRule,
  frameStyle,
  HEADER_H,
  placedRow,
} from './diffRow';
import {
  CodeLine,
  gutterBg,
  INLINE_MARKER_WIDTH,
  inlineGutterEdge,
  lineBg,
  linePaint,
  MARKER_PAD,
  markerBefore,
  type SearchRanges,
  splitGutterEdge,
} from './diffShared';

export { measureWidth } from '../layout/diffMeasure';
export type {
  EofRow,
  ExpandChrome,
  ExpandRow,
  FlatRow,
  HeaderRow,
  InlineFlatRow,
  LineRow,
  PairRow,
  SplitFlatRow,
} from '../model/flatDiff';
export {
  buildFlatDiff,
  diffRowKey,
  expandRowHeight,
  flatRowHeight,
  flatRowsHeight,
  flattenInlineDiff,
  flattenSplitDiff,
  isDiffFullyExpanded,
} from '../model/flatDiff';
export { HEADER_H, LINE_H } from './diffRow';
export type { HunkStage };
/** One expansion control takes a hunk-header row; long gaps stack two controls. */
export const EXPAND_H = HEADER_H;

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

export function isExpandChrome(row: { kind: string; buttons?: unknown }): boolean {
  return row.kind === 'expand' || (row.kind === 'header' && !!row.buttons);
}

export function lastExpandChromeIndex(
  rows: readonly { kind: string; buttons?: unknown }[],
): number {
  for (let i = rows.length - 1; i >= 0; i--) {
    if (isExpandChrome(rows[i]!)) return i;
  }
  return -1;
}

/** Expand chrome has no hunkRule; only the last bar in the file keeps a bottom edge. */
export function expandChromeClass(last: boolean): string {
  return cn(CHROME_BG, last && 'border-b border-diff-seam');
}

export function SplitGapFill({
  row,
  lastExpand = false,
  flushBottom = false,
}: {
  row: FlatRow;
  lastExpand?: boolean;
  flushTop?: boolean;
  flushBottom?: boolean;
}) {
  if (isExpandChrome(row))
    return <div className={cn('h-full w-full', expandChromeClass(lastExpand))} />;
  if (row.kind === 'header') return <div className={cn('h-full w-full', CHROME_BG)} />;
  if (row.kind === 'eof') return <div className={cn('h-full w-full', eofRule(flushBottom))} />;
  return <div className="h-full w-full" />;
}

function* rowContents(rows: readonly FlatRow[]): Iterable<string> {
  for (const row of rows) {
    if (row.kind === 'line') {
      yield row.line.content;
    } else if (row.kind === 'pair') {
      if (row.left) yield row.left.content;
      if (row.right) yield row.right.content;
    }
  }
}

function cachedContentWidth<T extends FlatRow>(
  cache: { rows: readonly T[] | null; width: number },
  rows: readonly T[],
): number {
  if (cache.rows !== rows) {
    cache.rows = rows;
    cache.width = contentWidth(rowContents(rows as readonly FlatRow[]));
  }
  return cache.width;
}

function* visibleRowContents(
  rows: readonly FlatRow[],
  items: readonly { index: number }[],
): Iterable<string> {
  for (const item of items) {
    const row = rows[item.index];
    if (!row) continue;
    if (row.kind === 'line') yield row.line.content;
    else if (row.kind === 'pair') {
      if (row.left) yield row.left.content;
      if (row.right) yield row.right.content;
    }
  }
}

function visibleDesktopIndexes(
  lines: readonly { key: object }[],
  rows: readonly FlatRow[],
  items: readonly { index: number }[],
): number[] {
  const indexOf = new Map<object, number>();
  lines.forEach((line, index) => indexOf.set(line.key, index));
  const out: number[] = [];
  for (const item of items) {
    const row = rows[item.index];
    if (!row) continue;
    const add = (line: DiffLine | null | undefined) => {
      if (!line) return;
      const index = indexOf.get(line);
      if (index !== undefined) out.push(index);
    };
    if (row.kind === 'line') add(row.line);
    else if (row.kind === 'pair') {
      add(row.left);
      add(row.right);
    }
  }
  return out;
}

const ROW_W: React.CSSProperties = { width: '100%', overflow: 'hidden' };

export interface LineMenuInfo {
  line: DiffLine;
  side?: 'old' | 'new';
}

interface CommonProps<TRow extends FlatRow = FlatRow> {
  gutterDigits?: number;
  rows: TRow[];
  readingKey?: string;
  onChangeOffsets?: (offsets: number[]) => void;
  language: string | null;
  useWordDiff: boolean;
  scrollRef: React.RefObject<HTMLDivElement>;
  viewportRef?: React.RefObject<HTMLDivElement>;
  hunkStage?: HunkStage;
  showChangeBar?: boolean;
  splitGutterPosition?: 'inner' | 'left';
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  onExpand?: (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => void;
  hoverHunk?: number | null;
  onHoverHunk?: (hunkIndex: number | null) => void;
  flashLines?: Set<DiffLine> | null;
  commentEpoch?: number;
  /** Language-tagged full lines. Null in the browser demo. */
  desktopLines?: readonly DesktopHighlightLine[] | null;
  /** Neighbor below draws a top rule — drop last chrome bottom only when content fills. */
  closeBottom?: boolean;
  /** Paint wrapped prefixes through the same virtual window. */
  wrap?: boolean;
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
  flashLines?: Set<DiffLine> | null,
  _flushTop = false,
  flushBottom = false,
  lastExpand = false,
  gutter = false,
  gutterHovered = false,
): string {
  const tint = overlayTint(!!rowFlashed(row, flashLines));
  if (isExpandChrome(row)) return cn(expandChromeClass(lastExpand), tint);
  if (row.kind === 'header') return CHROME_BG;
  if (row.kind === 'eof') return eofRule(flushBottom);
  if (row.kind === 'line') {
    const paint = linePaint(row.line);
    return cn(gutter ? gutterBg(paint, gutterHovered) : lineBg(paint), tint);
  }
  return tint;
}

function InlineChangeBar({
  rows,
  total,
  hunkStage,
  onHoverHunk,
  heightOf,
}: {
  rows: InlineFlatRow[];
  total: number;
  hunkStage?: HunkStage;
  onHoverHunk?: (hunkIndex: number | null) => void;
  heightOf?: (row: object) => number;
}) {
  return (
    <div
      className="relative w-5 shrink-0 bg-diff-change-bg"
      style={{ height: total }}
      aria-hidden={!hunkStage}
    >
      <ChangeBarBlocks
        blocks={changeBarBlocks(rows, 'inline', heightOf)}
        hunkStage={hunkStage}
        onHoverHunk={onHoverHunk}
      />
    </div>
  );
}

/** First FlatDiff / wrap chrome row — no top hairline under the file header. */
export function isChromeFlushTop(index: number): boolean {
  return index === 0;
}

function lineSelection(
  hunkStage: HunkStage | undefined,
  line: DiffLine | null | undefined,
  side?: 'old' | 'new',
) {
  if (!line || line.kind === 'context' || !hunkStage?.onLineToggle || !hunkStage.isLineSelected)
    return undefined;
  if (side && side !== (line.kind === 'addition' ? 'new' : 'old')) return undefined;
  const checked = hunkStage.isLineSelected(line);
  const number = line.kind === 'addition' ? line.newLineNo : line.oldLineNo;
  return {
    checked,
    label: `${checked ? 'Exclude' : 'Include'} ${line.kind === 'addition' ? 'added' : 'removed'} line ${number} ${checked ? 'from' : 'in'} commit`,
    onToggle: () => hunkStage.onLineToggle?.(line),
  };
}

// 'use no memo': the compiler caches getVirtualItems() on the stable virtualizer,
// so a long file stays on the first window (~viewport + overscan).
export function VirtualInlineDiffView({
  rows,
  readingKey,
  onChangeOffsets,
  language,
  useWordDiff,
  scrollRef,
  viewportRef,
  hunkStage,
  showChangeBar = true,
  onLineContextMenu,
  search,
  onExpand,
  hoverHunk = null,
  onHoverHunk,
  flashLines = null,
  commentEpoch,
  desktopLines = null,
  closeBottom = false,
  wrap = false,
  gutterDigits = 2,
}: CommonProps<InlineFlatRow>) {
  'use no memo';
  const paneRef = useRef<HTMLDivElement>(null!);
  const viewW = usePaneWidth(paneRef);
  const textWidth = Math.max(1, viewW - INLINE_MARKER_WIDTH);
  const layout = useMemo(
    () => buildRowLayout(rows, wrap ? (row) => wrappedFlatRowHeight(row, textWidth) : undefined),
    [rows, wrap, textWidth],
  );
  const virtualizer = useDiffVirtualizer(rows, scrollRef, wrap, textWidth, viewportRef, layout);
  useDiffReadingPosition(readingKey, rows, scrollRef, viewportRef, wrap, textWidth);
  useDiffChangeOffsets(rows, wrap, textWidth, onChangeOffsets, layout);
  const items = virtualizer.getVirtualItems();
  const total = Math.max(virtualizer.getTotalSize(), layout.total);

  const lastExpandAt = lastExpandChromeIndex(rows);
  const widthCache = useRef<{ rows: readonly InlineFlatRow[] | null; width: number }>({
    rows: null,
    width: 0,
  });
  const width = wrap ? 0 : cachedContentWidth(widthCache.current, rows);
  // A changed gutter lifts to the hover tint while its hunk is hovered or staged.
  const gutterActive = (hunkIndex?: number) =>
    hunkIndex != null && (hunkIndex === hoverHunk || !!hunkStage?.isStaged(hunkIndex));

  const layerRef = useRef<HTMLDivElement>(null!);
  const panes = [paneRef];
  const [panX, setPanX] = useState(0);
  useHorizontalPan(panes, wrap ? 0 : width, setPanX, readingKey);
  const paintOf = (content: string) => lineWindow(content, panX, viewW);
  const charWindow = wrap
    ? PREFIX_CHAR_WINDOW
    : paintedCharWindow(visibleRowContents(rows, items), panX, viewW);
  const barHeight = layout.heightOf;
  const colorEpoch = useDesktopHighlight(
    desktopLines,
    charWindow,
    desktopLines ? visibleDesktopIndexes(desktopLines, rows, items) : [],
  );
  useStableSelection(rows, scrollRef);

  return (
    <div
      className="diff-gutter-sizing relative flex items-start"
      style={{ ...frameStyle(total), '--diff-gutter-digits': gutterDigits } as React.CSSProperties}
      data-diff-content-h={total}
      data-wrap-col={wrap ? textWidth : undefined}
    >
      {showChangeBar && (
        <InlineChangeBar
          rows={rows}
          total={total}
          hunkStage={hunkStage}
          onHoverHunk={onHoverHunk}
          heightOf={barHeight}
        />
      )}
      <div
        className="relative w-[var(--diff-inline-gutter-width)] shrink-0 bg-diff-gutter-bg font-mono text-[10px]"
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
                inlineGutterEdge(row.kind === 'line' ? linePaint(row.line) : 'context'),
                rowShell(
                  row,
                  flashLines,
                  isChromeFlushTop(item.index),
                  closeBottom && item.index === rows.length - 1,
                  item.index === lastExpandAt,
                  true,
                  row.kind === 'line' && gutterActive(row.hunkIndex),
                ),
              )}
              style={placedRow(item.start, item.size)}
            >
              {row.kind === 'line' && (
                <div className="relative flex h-full">
                  <DiffGutter
                    text={row.line.oldLineNo?.toString() ?? ''}
                    selection={lineSelection(hunkStage, row.line, 'old')}
                    className={cn(
                      gutterBg(linePaint(row.line), gutterActive(row.hunkIndex)),
                      inlineGutterEdge(linePaint(row.line)),
                    )}
                  />
                  <DiffGutter
                    text={row.line.newLineNo?.toString() ?? ''}
                    selection={lineSelection(hunkStage, row.line, 'new')}
                    className={gutterBg(linePaint(row.line), gutterActive(row.hunkIndex))}
                  />
                </div>
              )}
              {row.kind === 'eof' && <EofGutterLabel />}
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
                    flashLines,
                    isChromeFlushTop(item.index),
                    closeBottom && item.index === rows.length - 1,
                    item.index === lastExpandAt,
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
            const win = paintOf(row.line.content);
            return (
              <div
                key={item.key}
                data-diff-row={item.index}
                data-char-start={wrap ? undefined : win.start}
                data-char-end={wrap ? undefined : win.end}
                className={cn(
                  'absolute left-0',
                  MARKER_PAD,
                  markerBefore(row.line.kind, linePaint(row.line)),
                )}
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
                    wrap={wrap}
                    commentEpoch={(commentEpoch ?? 0) + colorEpoch}
                    paint={wrap ? undefined : win.text}
                    paintRange={wrap ? undefined : { start: win.start, end: win.end }}
                    paintOffset={wrap ? undefined : win.offset}
                    clipHint={wrap ? undefined : win.hint}
                  />
                </LineContent>
              </div>
            );
          })}
          <SelectionSentinel edge="end" />
        </div>
      </div>
      {items.map((item) => {
        const row = rows[item.index];
        if (!row || (row.kind !== 'header' && row.kind !== 'expand')) return null;
        return (
          <DiffChromeBar
            key={item.key}
            split={false}
            lead={showChangeBar}
            buttons={row.kind === 'header' || row.kind === 'expand' ? row.buttons : undefined}
            hidden={row.kind === 'header' || row.kind === 'expand' ? row.hidden : undefined}
            hunkIndex={row.kind === 'header' ? (row.expandHunk ?? row.hunkIndex) : row.hunkIndex}
            onExpand={onExpand && bindExpand(onExpand, row.staged)}
            className={cn(
              'absolute inset-x-0 z-20',
              row.kind === 'expand' ? expandChromeClass(item.index === lastExpandAt) : CHROME_BG,
            )}
            style={placedRow(item.start, item.size)}
          >
            {row.kind === 'header' ? (
              <DiffHunkHeaderText header={row.header} />
            ) : (
              <UnmodifiedCaption hidden={row.hidden} />
            )}
          </DiffChromeBar>
        );
      })}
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
  onLineContextMenu,
  paneRef,
  layerRef,
  search,
  hunkStage,
  splitGutterPosition = 'inner',
  hoverHunk = null,
  flashLines = null,
  commentEpoch,
  paintOf,
  closeBottom = false,
  wrap = false,
}: CommonProps<SplitFlatRow> & {
  items: DiffVirtualItem[];
  total: number;
  side: 'old' | 'new';
  paneRef: React.RefObject<HTMLDivElement>;
  layerRef: React.RefObject<HTMLDivElement>;
  paintOf: (content: string) => ReturnType<typeof lineWindow>;
}) {
  const gutterOnRight = side === 'old' && splitGutterPosition === 'inner';
  const lastExpandAt = lastExpandChromeIndex(rows);
  // A changed gutter lifts to the hover tint while its hunk is hovered or staged.
  const gutterActive = (hunkIndex?: number) =>
    hunkIndex != null && (hunkIndex === hoverHunk || !!hunkStage?.isStaged(hunkIndex));
  const bgOf = (
    row: FlatRow,
    _flushTop = false,
    flushBottom = false,
    lastExpand = false,
    gutter = false,
  ): string => {
    const line = row.kind === 'pair' ? (side === 'old' ? row.left : row.right) : null;
    const paint = linePaint(line);
    const flashed = !!line && !!flashLines?.has(line);
    const tint = overlayTint(!!(flashed && paint !== 'context'));
    if (isExpandChrome(row)) return cn(expandChromeClass(lastExpand), tint);
    if (row.kind === 'header') return CHROME_BG;
    if (row.kind === 'eof') return eofRule(flushBottom);
    if (row.kind !== 'pair') return tint;
    if (!line) return gutter ? 'bg-diff-blank' : 'bg-diff-blank diff-empty';
    const hovered = gutter && paint !== 'context' && gutterActive(row.hunkIndex);
    return cn(gutter ? gutterBg(paint, hovered) : lineBg(paint), tint);
  };
  const ruled = (row: FlatRow, index: number, gutter = false) =>
    bgOf(
      row,
      isChromeFlushTop(index),
      closeBottom && index === rows.length - 1,
      index === lastExpandAt,
      gutter,
    );

  return (
    <div
      className={cn(
        'relative flex min-w-0 flex-1 items-start',
        gutterOnRight && 'flex-row-reverse',
      )}
    >
      <div
        className="relative w-[var(--diff-gutter-width)] shrink-0 bg-diff-gutter-bg font-mono text-[10px]"
        style={{ height: total }}
      >
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          const line = row.kind === 'pair' ? (side === 'old' ? row.left : row.right) : null;
          const paint = linePaint(line);
          return (
            <div
              key={item.key}
              className={cn(
                'absolute left-0 w-full',
                splitGutterEdge(gutterOnRight ? 'old' : 'new', line ? paint : false),
                ruled(row, item.index, true),
              )}
              style={placedRow(item.start, item.size)}
            >
              {line && (
                <DiffGutter
                  text={(side === 'old' ? line.oldLineNo : line.newLineNo)?.toString() ?? ''}
                  selection={lineSelection(hunkStage, line, side)}
                  className={gutterBg(paint, paint !== 'context' && gutterActive(row.hunkIndex))}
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
                style={{
                  ...placedRow(item.start, item.size),
                  backgroundPositionY: -item.start,
                }}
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
            const win = paintOf(line.content);
            return (
              <div
                key={item.key}
                data-diff-row={item.index}
                data-char-start={wrap ? undefined : win.start}
                data-char-end={wrap ? undefined : win.end}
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
                    wrap={wrap}
                    commentEpoch={commentEpoch}
                    paint={wrap ? undefined : win.text}
                    paintRange={wrap ? undefined : { start: win.start, end: win.end }}
                    paintOffset={wrap ? undefined : win.offset}
                    clipHint={wrap ? undefined : win.hint}
                  />
                </LineContent>
              </div>
            );
          })}
          <SelectionSentinel edge="end" />
        </div>
      </div>
    </div>
  );
}

function SplitGapColumn({
  rows,
  items,
  total,
  closeBottom = false,
  hunkStage,
  onHoverHunk,
  heightOf,
}: {
  rows: SplitFlatRow[];
  items: DiffVirtualItem[];
  total: number;
  closeBottom?: boolean;
  hunkStage?: HunkStage;
  onHoverHunk?: (hunkIndex: number | null) => void;
  heightOf?: (row: object) => number;
}) {
  const lastExpandAt = lastExpandChromeIndex(rows);
  return (
    <div
      className="relative w-5 shrink-0 bg-diff-change-bg"
      style={{ height: total }}
      aria-hidden={!hunkStage}
    >
      <ChangeBarBlocks
        blocks={changeBarBlocks(rows, 'split', heightOf)}
        hunkStage={hunkStage}
        onHoverHunk={onHoverHunk}
      />
      {items.map((item) => {
        const row = rows[item.index];
        if (!row || row.kind === 'pair') return null;
        return (
          <div
            key={item.key}
            className="pointer-events-none absolute left-0 w-full"
            style={placedRow(item.start, item.size)}
          >
            <SplitGapFill
              row={row}
              lastExpand={item.index === lastExpandAt}
              flushTop={isChromeFlushTop(item.index)}
              flushBottom={closeBottom && item.index === rows.length - 1}
            />
          </div>
        );
      })}
    </div>
  );
}

// Same opt-out as VirtualInlineDiffView — split is the yarn-delete path.
export function VirtualSplitDiffView(props: CommonProps<SplitFlatRow>) {
  'use no memo';
  const wrap = props.wrap ?? false;
  const paneL = useRef<HTMLDivElement>(null!);
  const paneR = useRef<HTMLDivElement>(null!);
  const viewW = usePaneWidth(paneL);
  const textWidth = Math.max(1, viewW);
  const layout = useMemo(
    () =>
      buildRowLayout(props.rows, wrap ? (row) => wrappedFlatRowHeight(row, textWidth) : undefined),
    [props.rows, wrap, textWidth],
  );
  const virtualizer = useDiffVirtualizer(
    props.rows,
    props.scrollRef,
    wrap,
    textWidth,
    props.viewportRef,
    layout,
  );
  useDiffReadingPosition(
    props.readingKey,
    props.rows,
    props.scrollRef,
    props.viewportRef,
    wrap,
    textWidth,
  );
  useDiffChangeOffsets(props.rows, wrap, textWidth, props.onChangeOffsets, layout);
  const items =
    !props.viewportRef && !wrap && props.rows.length <= EAGER_SPLIT_ROW_LIMIT
      ? layout.items
      : virtualizer.getVirtualItems();
  const total = Math.max(virtualizer.getTotalSize(), layout.total);
  const layerL = useRef<HTMLDivElement>(null!);
  const layerR = useRef<HTMLDivElement>(null!);
  const panes = [paneL, paneR];
  const [panX, setPanX] = useState(0);
  const widthCache = useRef<{ rows: readonly SplitFlatRow[] | null; width: number }>({
    rows: null,
    width: 0,
  });
  const width = wrap ? 0 : cachedContentWidth(widthCache.current, props.rows);
  useHorizontalPan(panes, wrap ? 0 : width, setPanX, props.readingKey);
  const paintOf = (content: string) => lineWindow(content, panX, viewW);
  const charWindow = wrap
    ? PREFIX_CHAR_WINDOW
    : paintedCharWindow(visibleRowContents(props.rows, items), panX, viewW);
  const barHeight = layout.heightOf;
  const colorEpoch = useDesktopHighlight(
    props.desktopLines ?? null,
    charWindow,
    props.desktopLines ? visibleDesktopIndexes(props.desktopLines, props.rows, items) : [],
  );
  useStableSelection(props.rows, props.scrollRef);
  const lastExpandAt = lastExpandChromeIndex(props.rows);

  return (
    <div
      className="diff-gutter-sizing relative flex items-start"
      style={
        {
          ...frameStyle(total),
          '--diff-gutter-digits': props.gutterDigits ?? 2,
        } as React.CSSProperties
      }
      data-diff-content-h={total}
      data-wrap-col={wrap ? textWidth : undefined}
    >
      <SplitHalf
        {...props}
        items={items}
        total={total}
        side="old"
        paneRef={paneL}
        layerRef={layerL}
        paintOf={paintOf}
        commentEpoch={(props.commentEpoch ?? 0) + colorEpoch}
      />
      {props.showChangeBar !== false && (
        <SplitGapColumn
          rows={props.rows}
          items={items}
          total={total}
          closeBottom={props.closeBottom}
          hunkStage={props.hunkStage}
          onHoverHunk={props.onHoverHunk}
          heightOf={barHeight}
        />
      )}
      <SplitHalf
        {...props}
        items={items}
        total={total}
        side="new"
        paneRef={paneR}
        layerRef={layerR}
        paintOf={paintOf}
        commentEpoch={(props.commentEpoch ?? 0) + colorEpoch}
      />
      {items.map((item) => {
        const row = props.rows[item.index];
        if (!row || (row.kind !== 'header' && row.kind !== 'expand' && row.kind !== 'eof')) {
          return null;
        }
        const lastExpand = item.index === lastExpandAt;
        const flushBottom = !!props.closeBottom && item.index === props.rows.length - 1;
        const expandHunk =
          row.kind === 'header' ? (row.expandHunk ?? row.hunkIndex) : row.hunkIndex;
        const expandStaged = row.kind === 'eof' ? undefined : row.staged;
        return (
          <DiffChromeBar
            key={item.key}
            split
            lead={props.showChangeBar !== false}
            buttons={row.kind === 'header' || row.kind === 'expand' ? row.buttons : undefined}
            hidden={row.kind === 'header' || row.kind === 'expand' ? row.hidden : undefined}
            hunkIndex={expandHunk}
            onExpand={props.onExpand && bindExpand(props.onExpand, expandStaged)}
            className={cn(
              'absolute inset-x-0 z-20',
              row.kind === 'header' && CHROME_BG,
              row.kind === 'expand' && expandChromeClass(lastExpand),
              row.kind === 'eof' && eofRule(flushBottom),
            )}
            style={placedRow(item.start, item.size)}
          >
            {row.kind === 'header' ? <DiffHunkHeaderText header={row.header} /> : null}
            {row.kind === 'expand' ? <UnmodifiedCaption hidden={row.hidden} /> : null}
            {row.kind === 'eof' ? <DiffSpanLabel>EOF</DiffSpanLabel> : null}
          </DiffChromeBar>
        );
      })}
    </div>
  );
}

type VirtualDiffProps = Omit<CommonProps, 'rows'> & {
  diff: FileDiff;
  /** Prebuilt FlatDiff — when set, skips a second flatten. */
  rows?: FlatRow[];
  chrome?: ExpandChrome;
};

/**
 * Expansion inserts rows the user asked for, and the painter remounts around it,
 * so the browser resets the scroll. Hold it across that one render: the control
 * you clicked stays under the cursor. A reload keeps the reading anchor instead
 * (see `useDiffReadingPosition`); the two never fight over the same render.
 */
function useExpandScrollHold(
  scrollRef: React.RefObject<HTMLDivElement>,
  onExpand: ((hunkIndex: number, kind: ExpansionKind, staged?: boolean) => void) | undefined,
) {
  const held = useRef<number | null>(null);
  const hold = (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => {
    held.current = scrollRef.current?.scrollTop ?? null;
    onExpand?.(hunkIndex, kind, staged);
  };
  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (held.current == null || !root) return;
    root.scrollTop = held.current;
    held.current = null;
  });
  return hold;
}

/** Keep the painter mounted as file data changes; prefer rows from the paint seam. */
export function VirtualInlineDiff({ diff, rows, chrome = null, ...props }: VirtualDiffProps) {
  const onExpand = useExpandScrollHold(props.scrollRef, props.onExpand);
  const resolved = (rows as InlineFlatRow[] | undefined) ?? flattenInlineDiff(diff, chrome);
  return (
    <VirtualInlineDiffView
      rows={resolved}
      {...props}
      onExpand={onExpand}
      gutterDigits={Math.max(props.gutterDigits ?? 2, diffGutterDigits(diff))}
    />
  );
}

export function VirtualSplitDiff({ diff, rows, chrome = null, ...props }: VirtualDiffProps) {
  const onExpand = useExpandScrollHold(props.scrollRef, props.onExpand);
  const resolved = (rows as SplitFlatRow[] | undefined) ?? flattenSplitDiff(diff, chrome);
  return (
    <VirtualSplitDiffView
      rows={resolved}
      {...props}
      onExpand={onExpand}
      gutterDigits={Math.max(props.gutterDigits ?? 2, diffGutterDigits(diff))}
    />
  );
}
