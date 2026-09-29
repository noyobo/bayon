import type { DiffLine, FileDiff } from '@bayon/core';
import { cn, overlayTint } from '@bayon/design-system';
import { useRef, useState } from 'react';
import { windowedLineSpan } from '@/shared/highlight';
import { changeBarBlocks } from './changeBar';
import {
  bindExpand,
  ChangeBarBlocks,
  DiffChromeBar,
  DiffHunkHeaderText,
  DiffSpanLabel,
  EofGutterLabel,
  ExpandBar,
  gutterExpandButtons,
  type HunkStage,
  UnmodifiedCaption,
} from './diffChrome';
import { LineContent } from './diffMarks';
import { contentWidth } from './diffMeasure';
import { CHROME_BG, DiffGutter, eofRule, frameStyle, HEADER_H, placedRow } from './diffRow';
import { useStableSelection } from './diffSelection';
import {
  CodeLine,
  gutterBg,
  inlineGutterEdge,
  lineBg,
  MARKER_PAD,
  markerBefore,
  type SearchRanges,
  splitGutterEdge,
} from './diffShared';
import {
  type DiffVirtualItem,
  EAGER_SPLIT_ROW_LIMIT,
  materializeRows,
  useDiffVirtualizer,
  useHorizontalPan,
  usePaneWidth,
} from './diffVirtual';
import {
  type ExpandChrome,
  type FlatRow,
  flatRowsHeight,
  flattenInlineDiff,
  flattenSplitDiff,
  type InlineFlatRow,
  type SplitFlatRow,
} from './flatDiff';
import { useDiffScrollGate } from './scrollGate';
import type { ExpansionKind } from './textDiffExpansion';

export { measureWidth } from './diffMeasure';
export { HEADER_H, LINE_H } from './diffRow';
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
} from './flatDiff';
export {
  buildFlatDiff,
  diffRowKey,
  expandRowHeight,
  flatRowHeight,
  flatRowsHeight,
  flattenInlineDiff,
  flattenSplitDiff,
  isDiffFullyExpanded,
} from './flatDiff';
export type { HunkStage };
/** Expand / unmodified chrome matches hunk header height. Buttons sit side by side. */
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

/** Remount when mode or Hunk contents change — not when Expand text arrives late. */
export function virtualDiffKey(mode: 'inline' | 'split', diff: FileDiff): string {
  const hunks = diff.hunks.map((hunk) => `${hunk.header}:${hunk.lines.length}`).join('|');
  return `${mode}:${hunks}`;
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

export interface LineMenuInfo {
  line: DiffLine;
  side?: 'old' | 'new';
}

interface CommonProps<TRow extends FlatRow = FlatRow> {
  rows: TRow[];
  language: string | null;
  useWordDiff: boolean;
  scrollRef: React.RefObject<HTMLDivElement>;
  hunkStage?: HunkStage;
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  onExpand?: (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => void;
  hoverHunk?: number | null;
  onHoverHunk?: (hunkIndex: number | null) => void;
  flashLines?: Set<DiffLine> | null;
  commentEpoch?: number;
  /** Neighbor below draws a top rule — drop last chrome bottom only when content fills. */
  closeBottom?: boolean;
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
  if (row.kind === 'line')
    return cn(gutter ? gutterBg(row.line.kind, gutterHovered) : lineBg(row.line.kind), tint);
  return tint;
}

function InlineChangeBar({
  rows,
  total,
  hunkStage,
  onHoverHunk,
}: {
  rows: InlineFlatRow[];
  total: number;
  hunkStage?: HunkStage;
  onHoverHunk?: (hunkIndex: number | null) => void;
}) {
  return (
    <div
      className="relative w-5 shrink-0 bg-diff-change-bg"
      style={{ height: total }}
      aria-hidden={!hunkStage}
    >
      <ChangeBarBlocks
        blocks={changeBarBlocks(rows, 'inline')}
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

// 'use no memo': the compiler caches getVirtualItems() on the stable virtualizer,
// so a long file stays on the first window (~viewport + overscan).
export function VirtualInlineDiffView({
  rows,
  language,
  useWordDiff,
  scrollRef,
  hunkStage,
  onLineContextMenu,
  search,
  onExpand,
  hoverHunk = null,
  onHoverHunk,
  flashLines = null,
  commentEpoch,
  closeBottom = false,
}: CommonProps<InlineFlatRow>) {
  'use no memo';
  const virtualizer = useDiffVirtualizer(rows, scrollRef);
  const scrollEpoch = useDiffScrollGate(scrollRef);
  const items = virtualizer.getVirtualItems();
  const total = Math.max(virtualizer.getTotalSize(), flatRowsHeight(rows));

  const lastExpandAt = lastExpandChromeIndex(rows);
  const width = contentWidth(rowContents(rows));
  // A changed gutter lifts to the hover tint while its hunk is hovered or staged.
  const gutterActive = (hunkIndex?: number) =>
    hunkIndex != null && (hunkIndex === hoverHunk || !!hunkStage?.isStaged(hunkIndex));

  const paneRef = useRef<HTMLDivElement>(null!);
  const layerRef = useRef<HTMLDivElement>(null!);
  const panes = [paneRef];
  const [panX, setPanX] = useState(0);
  const viewW = usePaneWidth(paneRef);
  useHorizontalPan(panes, width, setPanX);
  const paintOf = (content: string) => windowedLineSpan(content, panX, viewW);
  useStableSelection(rows, scrollRef);

  return (
    <div
      className="relative flex items-start"
      style={frameStyle(total)}
      data-diff-content-h={total}
    >
      <InlineChangeBar rows={rows} total={total} hunkStage={hunkStage} onHoverHunk={onHoverHunk} />
      <div className="relative w-[82px] shrink-0 bg-diff-gutter-bg" style={{ height: total }}>
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          const gutterButtons = gutterExpandButtons(false, row);
          return (
            <div
              key={item.key}
              className={cn(
                'absolute left-0 flex w-full',
                inlineGutterEdge(row.kind === 'line' ? row.line.kind : 'context'),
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
                    className={cn(
                      gutterBg(row.line.kind, gutterActive(row.hunkIndex)),
                      inlineGutterEdge(row.line.kind),
                    )}
                  />
                  <DiffGutter
                    text={row.line.newLineNo?.toString() ?? ''}
                    className={gutterBg(row.line.kind, gutterActive(row.hunkIndex))}
                  />
                </div>
              )}
              {row.kind === 'eof' && <EofGutterLabel />}
              {gutterButtons && onExpand && (row.kind === 'header' || row.kind === 'expand') && (
                <ExpandBar
                  hunkIndex={
                    row.kind === 'header' ? (row.expandHunk ?? row.hunkIndex) : row.hunkIndex
                  }
                  buttons={gutterButtons}
                  onExpand={bindExpand(onExpand, row.staged)}
                />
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
            return (
              <div
                key={item.key}
                data-diff-row={item.index}
                className={cn('absolute left-0', MARKER_PAD, markerBefore(row.line.kind))}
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
                    scrollEpoch={scrollEpoch}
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
              <DiffChromeBar
                key={item.key}
                split={false}
                className="absolute left-0 w-full"
                style={placedRow(item.start, item.size)}
              >
                <DiffHunkHeaderText header={row.header} />
              </DiffChromeBar>
            );
          }
          if (row.kind === 'expand') {
            return (
              <DiffChromeBar
                key={item.key}
                split={false}
                className="absolute left-0 w-full"
                style={placedRow(item.start, item.size)}
              >
                <UnmodifiedCaption hidden={row.hidden} />
              </DiffChromeBar>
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
  onLineContextMenu,
  paneRef,
  layerRef,
  search,
  hunkStage,
  hoverHunk = null,
  flashLines = null,
  commentEpoch,
  paintOf,
  closeBottom = false,
  scrollEpoch = 0,
}: CommonProps<SplitFlatRow> & {
  items: DiffVirtualItem[];
  total: number;
  side: 'old' | 'new';
  paneRef: React.RefObject<HTMLDivElement>;
  layerRef: React.RefObject<HTMLDivElement>;
  paintOf: (content: string) => { start: number; end: number };
  scrollEpoch?: number;
}) {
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
    const flashed = !!line && !!flashLines?.has(line);
    const changed = !!line && line.kind === (side === 'old' ? 'deletion' : 'addition');
    const tint = overlayTint(!!(flashed && changed));
    if (isExpandChrome(row)) return cn(expandChromeClass(lastExpand), tint);
    if (row.kind === 'header') return CHROME_BG;
    if (row.kind === 'eof') return eofRule(flushBottom);
    if (row.kind !== 'pair') return tint;
    if (!line) return 'bg-diff-blank';
    const kind = line.kind === 'context' ? 'context' : side === 'old' ? 'deletion' : 'addition';
    const hovered = gutter && kind !== 'context' && gutterActive(row.hunkIndex);
    return cn(gutter ? gutterBg(kind, hovered) : lineBg(kind), tint);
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
        side === 'old' && 'flex-row-reverse',
      )}
    >
      <div className="relative w-10 shrink-0 bg-diff-gutter-bg" style={{ height: total }}>
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          const line = row.kind === 'pair' ? (side === 'old' ? row.left : row.right) : null;
          const changed = !!line && line.kind === (side === 'old' ? 'deletion' : 'addition');
          return (
            <div
              key={item.key}
              className={cn(
                'absolute left-0 w-full',
                splitGutterEdge(side, changed),
                ruled(row, item.index, true),
              )}
              style={placedRow(item.start, item.size)}
            >
              {line && (
                <DiffGutter
                  text={(side === 'old' ? line.oldLineNo : line.newLineNo)?.toString() ?? ''}
                  className={gutterBg(
                    line.kind === 'context' ? 'context' : side === 'old' ? 'deletion' : 'addition',
                    changed && gutterActive(row.hunkIndex),
                  )}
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
                    scrollEpoch={scrollEpoch}
                    paint={paintOf(line.content)}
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
}: {
  rows: SplitFlatRow[];
  items: DiffVirtualItem[];
  total: number;
  closeBottom?: boolean;
  hunkStage?: HunkStage;
  onHoverHunk?: (hunkIndex: number | null) => void;
}) {
  const lastExpandAt = lastExpandChromeIndex(rows);
  const blocks = changeBarBlocks(rows, 'split');
  return (
    <div
      className="relative w-5 shrink-0 bg-diff-change-bg"
      style={{ height: total }}
      aria-hidden={!hunkStage}
    >
      <ChangeBarBlocks blocks={blocks} hunkStage={hunkStage} onHoverHunk={onHoverHunk} />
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
  const virtualizer = useDiffVirtualizer(props.rows, props.scrollRef);
  const scrollEpoch = useDiffScrollGate(props.scrollRef);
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
  const paintOf = (content: string) => windowedLineSpan(content, panX, viewW);
  useStableSelection(props.rows, props.scrollRef);
  const lastExpandAt = lastExpandChromeIndex(props.rows);

  return (
    <div
      className="relative flex items-start"
      style={frameStyle(total)}
      data-diff-content-h={total}
    >
      <SplitHalf
        {...props}
        items={items}
        total={total}
        side="old"
        paneRef={paneL}
        layerRef={layerL}
        paintOf={paintOf}
        scrollEpoch={scrollEpoch}
      />
      <SplitGapColumn
        rows={props.rows}
        items={items}
        total={total}
        closeBottom={props.closeBottom}
        hunkStage={props.hunkStage}
        onHoverHunk={props.onHoverHunk}
      />
      <SplitHalf
        {...props}
        items={items}
        total={total}
        side="new"
        paneRef={paneR}
        layerRef={layerR}
        paintOf={paintOf}
        scrollEpoch={scrollEpoch}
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
            buttons={row.kind === 'header' || row.kind === 'expand' ? row.buttons : undefined}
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

/** Owns remount key. Prefer a FlatDiff from the paint seam; else flatten here. */
export function VirtualInlineDiff({ diff, rows, chrome = null, ...props }: VirtualDiffProps) {
  const resolved = (rows as InlineFlatRow[] | undefined) ?? flattenInlineDiff(diff, chrome);
  return <VirtualInlineDiffView key={virtualDiffKey('inline', diff)} rows={resolved} {...props} />;
}

export function VirtualSplitDiff({ diff, rows, chrome = null, ...props }: VirtualDiffProps) {
  const resolved = (rows as SplitFlatRow[] | undefined) ?? flattenSplitDiff(diff, chrome);
  return <VirtualSplitDiffView key={virtualDiffKey('split', diff)} rows={resolved} {...props} />;
}
