import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { cn, overlayTint, PaneEmpty } from '@bayon/design-system';
import { FileText } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { useUi } from '@/features/ui/store';
import { languageOf } from '@/shared/highlight';
import { changeBarBlocks, changeBarMark } from './changeBar';
import {
  bindExpand,
  ChangeBarCell,
  DiffChromeBar,
  DiffHunkHeaderText,
  DiffSpanLabel,
  type HunkStage,
  UnmodifiedCaption,
} from './diffChrome';
import type { DiffExpand } from './diffPaint';
import { DiffGutter, eofRule, HEADER_H, LINE_H, rowStyle } from './diffRow';
import {
  CodeLine,
  gutter,
  gutterBg,
  gutterHoverEdges,
  lineBg,
  pairHunkLines,
  prepareCommentStates,
  type SearchRanges,
  splitGutterEdge,
  wrapUnavailable,
} from './diffShared';
import {
  buildFlatDiff,
  changeRegionLinesFromRows,
  type ExpandChrome,
  type FlatRow,
} from './flatDiff';
import {
  type ExpandButton,
  type ExpansionKind,
  placeExpandGaps,
  trailingExpandGaps,
} from './textDiffExpansion';
import {
  expandChromeClass,
  expandRowHeight,
  isChromeFlushTop,
  type LineMenuInfo,
  VirtualInlineDiff,
  VirtualSplitDiff,
} from './VirtualDiff';

export type { HunkStage };

interface HunkProps {
  hunk: DiffHunk;
  language: string | null;
  useWordDiff: boolean;
  hunkStage?: HunkStage;
  hunkIndex?: number;
  onHoverHunk?: (hunkIndex: number | null) => void;
  search?: SearchRanges;
  expandButtons?: ExpandButton[];
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  /** Side-local index when the header's Expand target is not `hunkIndex`. */
  expandHunk?: number;
  expandHeight?: number;
  hovered?: boolean;
  flashLines?: Set<DiffLine> | null;
  commentEpoch?: number;
  flushTop?: boolean;
  lastExpand?: boolean;
}

function HunkHeader({
  hunk,
  split,
  expandButtons,
  onExpand,
  hunkIndex = 0,
  expandHeight,
  lastExpand,
}: {
  hunk: DiffHunk;
  split: boolean;
  expandButtons?: ExpandButton[];
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  hunkIndex?: number;
  expandHeight?: number;
  flushTop?: boolean;
  lastExpand?: boolean;
}) {
  return (
    <DiffChromeBar
      split={split}
      lead={!split}
      buttons={expandButtons}
      hunkIndex={hunkIndex}
      onExpand={onExpand}
      className={cn(
        'sticky left-0 items-stretch',
        expandButtons ? expandChromeClass(!!lastExpand) : 'bg-surface-raised',
      )}
      style={rowStyle(expandHeight != null ? Math.max(HEADER_H, expandHeight) : HEADER_H)}
    >
      <DiffHunkHeaderText header={hunk.header} />
    </DiffChromeBar>
  );
}

function WrappedEofRow({ closeBottom, split }: { closeBottom?: boolean; split: boolean }) {
  return (
    <DiffChromeBar split={split} lead={!split} className={eofRule(closeBottom)} style={rowStyle()}>
      <DiffSpanLabel>EOF</DiffSpanLabel>
    </DiffChromeBar>
  );
}

function searchTint(line: DiffLine | null, search?: SearchRanges): React.CSSProperties {
  const ranges = line ? search?.get(line) : undefined;
  if (!ranges) return {};
  const current = ranges.some((r) => r.current);
  return { backgroundColor: `hsl(var(--primary) / ${current ? 0.28 : 0.14})` };
}

function isCurrent(line: DiffLine | null, search?: SearchRanges): true | undefined {
  return line && search?.get(line)?.some((r) => r.current) ? true : undefined;
}

function WrappedInlineHunk({
  hunk,
  language,
  useWordDiff,
  hunkStage,
  hunkIndex = 0,
  onHoverHunk,
  search,
  expandButtons,
  onExpand,
  expandHunk,
  expandHeight,
  hovered,
  flashLines,
  commentEpoch,
  flushTop,
  lastExpand,
}: HunkProps) {
  const pairs = pairHunkLines(hunk);
  const counterpart = (() => {
    const map = new Map();
    for (const p of pairs) {
      if (p.left && p.right && p.left !== p.right) {
        map.set(p.left, p.right);
        map.set(p.right, p.left);
      }
    }
    return map;
  })();

  const bars = changeBarBlocks(
    hunk.lines.map((line) => ({ kind: 'line' as const, line, hunkIndex })),
    'inline',
    () => 1,
  );
  return (
    <div>
      <HunkHeader
        hunk={hunk}
        split={false}
        expandButtons={expandButtons}
        onExpand={onExpand}
        hunkIndex={expandHunk ?? hunkIndex}
        expandHeight={expandHeight}
        flushTop={flushTop}
        lastExpand={lastExpand}
      />
      {hunk.lines.map((line, i) => {
        const bar = changeBarMark(bars, i);
        return (
          <div
            key={i}
            className={cn(
              'relative flex group',
              lineBg(line.kind),
              overlayTint(!!flashLines?.has(line)),
            )}
            style={{ minHeight: LINE_H, ...searchTint(line, search) }}
            data-search-current={isCurrent(line, search)}
          >
            <ChangeBarCell
              active={bar.active}
              showCheck={bar.check}
              hunkStage={hunkStage}
              hunkIndex={hunkIndex}
              onHoverHunk={onHoverHunk}
              tabIndex={bar.check ? 0 : -1}
            />
            <div
              className={cn(
                'relative flex',
                gutterHoverEdges(!!hovered && line.kind !== 'context'),
              )}
            >
              <DiffGutter text={gutter(line.oldLineNo)} className={gutterBg(line.kind)} />
              <DiffGutter text={gutter(line.newLineNo)} className={gutterBg(line.kind)} />
            </div>
            <span
              className={cn(
                'w-5 shrink-0 select-none text-center font-mono text-xs leading-5',
                line.kind === 'addition' && 'text-success',
                line.kind === 'deletion' && 'text-danger',
              )}
            >
              {line.kind === 'addition' ? '+' : line.kind === 'deletion' ? '−' : ''}
            </span>
            <div className="min-w-0 flex-1 px-1">
              <CodeLine
                line={line}
                pair={counterpart.get(line)}
                language={language}
                useWordDiff={useWordDiff}
                side={line.kind === 'deletion' ? 'old' : 'new'}
                wrap
                commentEpoch={commentEpoch}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function WrappedSplitHunk({
  hunk,
  language,
  useWordDiff,
  hunkStage,
  hunkIndex = 0,
  onHoverHunk,
  search,
  expandButtons,
  onExpand,
  expandHunk,
  expandHeight,
  hovered,
  flashLines,
  commentEpoch,
  flushTop,
  lastExpand,
}: HunkProps) {
  const pairs = pairHunkLines(hunk);
  const bars = changeBarBlocks(
    pairs.map((pair) => ({ kind: 'pair' as const, left: pair.left, right: pair.right, hunkIndex })),
    'split',
    () => 1,
  );
  return (
    <div>
      <HunkHeader
        hunk={hunk}
        split
        expandButtons={expandButtons}
        onExpand={onExpand}
        hunkIndex={expandHunk ?? hunkIndex}
        expandHeight={expandHeight}
        flushTop={flushTop}
        lastExpand={lastExpand}
      />
      {pairs.map((pair, i) => {
        const bar = changeBarMark(bars, i);
        return (
          <div key={i} className="flex">
            <div
              className={cn(
                'relative flex min-w-0 flex-1 flex-row-reverse group',
                pair.left
                  ? lineBg(pair.left.kind === 'context' ? 'context' : 'deletion')
                  : 'bg-surface-raised',
                overlayTint(
                  !!(pair.left && flashLines?.has(pair.left) && pair.left.kind === 'deletion'),
                ),
              )}
              style={{ minHeight: LINE_H, ...searchTint(pair.left, search) }}
              data-search-current={isCurrent(pair.left, search)}
            >
              <div
                className={cn(
                  'relative h-full',
                  pair.left?.kind === 'deletion' && splitGutterEdge('old'),
                  gutterHoverEdges(!!hovered && pair.left?.kind === 'deletion', 'old'),
                )}
              >
                <DiffGutter
                  text={pair.left ? gutter(pair.left.oldLineNo) : ''}
                  className={
                    pair.left
                      ? gutterBg(pair.left.kind === 'context' ? 'context' : 'deletion')
                      : undefined
                  }
                />
              </div>
              <div className="min-w-0 flex-1 px-1.5">
                {pair.left && (
                  <CodeLine
                    line={pair.left}
                    pair={pair.left.kind !== 'context' ? pair.right : null}
                    language={language}
                    useWordDiff={useWordDiff}
                    side="old"
                    wrap
                    commentEpoch={commentEpoch}
                  />
                )}
              </div>
            </div>
            <div className="relative w-5 shrink-0">
              <ChangeBarCell
                active={bar.active}
                overlay
                showCheck={bar.check}
                hunkStage={hunkStage}
                hunkIndex={hunkIndex}
                onHoverHunk={onHoverHunk}
                tabIndex={bar.check ? 0 : -1}
              />
            </div>
            <div
              className={cn(
                'relative flex min-w-0 flex-1 group',
                pair.right
                  ? lineBg(pair.right.kind === 'context' ? 'context' : 'addition')
                  : 'bg-surface-raised',
                overlayTint(
                  !!(pair.right && flashLines?.has(pair.right) && pair.right.kind === 'addition'),
                ),
              )}
              style={{ minHeight: LINE_H, ...searchTint(pair.right, search) }}
              data-search-current={isCurrent(pair.right, search)}
            >
              <div
                className={cn(
                  'relative h-full',
                  pair.right?.kind === 'addition' && splitGutterEdge('new'),
                  gutterHoverEdges(!!hovered && pair.right?.kind === 'addition', 'new'),
                )}
              >
                <DiffGutter
                  text={pair.right ? gutter(pair.right.newLineNo) : ''}
                  className={
                    pair.right
                      ? gutterBg(pair.right.kind === 'context' ? 'context' : 'addition')
                      : undefined
                  }
                />
              </div>
              <div className="min-w-0 flex-1 px-1.5">
                {pair.right && (
                  <CodeLine
                    line={pair.right}
                    pair={pair.right.kind !== 'context' ? pair.left : null}
                    language={language}
                    useWordDiff={useWordDiff}
                    side="new"
                    wrap
                    commentEpoch={commentEpoch}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ImageDiff({ diff }: { diff: FileDiff }) {
  const mime = diff.path.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  if (!diff.oldImage && !diff.newImage) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="Image unavailable"
        description="The contents could not be loaded."
      />
    );
  }
  return (
    <div className="flex gap-4 p-4">
      {diff.oldImage && (
        <figure className="flex-1 rounded-lg border border-danger/40 bg-surface p-3 text-center">
          <img
            src={`data:${mime};base64,${diff.oldImage}`}
            alt="Previous version"
            className="mx-auto max-h-72 max-w-full"
          />
          <figcaption className="mt-2 text-xs text-danger">Before</figcaption>
        </figure>
      )}
      {diff.newImage && (
        <figure className="flex-1 rounded-lg border border-success/40 bg-surface p-3 text-center">
          <img
            src={`data:${mime};base64,${diff.newImage}`}
            alt="New version"
            className="mx-auto max-h-72 max-w-full"
          />
          <figcaption className="mt-2 text-xs text-success">After</figcaption>
        </figure>
      )}
    </div>
  );
}

export function DiffViewer({
  diff,
  scrollRef,
  hunkStage,
  onLineContextMenu,
  search,
  expand = null,
  rows: rowsProp,
  flashChangeIndex = null,
  closeBottom = false,
}: {
  diff: FileDiff;
  scrollRef?: React.RefObject<HTMLDivElement>;
  hunkStage?: HunkStage;
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  /** One Expand paint interface — gaps + eof + handler. */
  expand?: DiffExpand | null;
  /** Prebuilt FlatDiff from the paint seam (virtual path). */
  rows?: FlatRow[];
  flashChangeIndex?: number | null;
  /** Neighbor below draws a top rule — last chrome omits its bottom when flush. */
  closeBottom?: boolean;
}) {
  const diffView = useUi((s) => s.diffView);
  const useWord = useUi((s) => s.wordDiff);
  const wrapLines = useUi((s) => s.wrapLines);
  const language = languageOf(diff.path);
  const [commentEpoch, setCommentEpoch] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      prepareCommentStates(diff, language);
      setCommentEpoch((n) => n + 1);
    };
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(run);
      return () => {
        cancelled = true;
        cancelIdleCallback(id);
      };
    }
    const id = window.setTimeout(run, 0);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [diff, language]);
  const split = diffView === 'split';
  const wrap = wrapLines && !wrapUnavailable(diff);
  const chrome: ExpandChrome = expand ? { gaps: expand.gaps, eof: expand.eof } : null;
  const onExpand = expand?.onExpand;
  const gaps = chrome?.gaps ?? [];
  const lastGapAt = gaps.reduce((max, gap) => (gap.at > max ? gap.at : max), -1);
  const showEof = !!chrome?.eof;
  const rows = rowsProp ?? (!wrap ? buildFlatDiff(diff, diffView, chrome) : undefined);

  const [hoverHunk, setHoverHunk] = useState<number | null>(null);
  const flashLines =
    flashChangeIndex != null && rows
      ? changeRegionLinesFromRows(rows, flashChangeIndex)
      : flashChangeIndex != null
        ? changeRegionLinesFromRows(buildFlatDiff(diff, diffView, chrome), flashChangeIndex)
        : null;

  if (diff.isImage) return <ImageDiff diff={diff} />;
  if (diff.isBinary) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="Binary file"
        description="There is no text diff for this file."
      />
    );
  }
  if (diff.hunks.length === 0) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="No changes"
        description="This revision matches the previous one."
      />
    );
  }

  if (!wrap && scrollRef) {
    const props = {
      diff,
      rows,
      chrome,
      language,
      useWordDiff: useWord,
      scrollRef,
      hunkStage,
      onLineContextMenu,
      search,
      onExpand: onExpand,
      hoverHunk,
      onHoverHunk: setHoverHunk,
      flashLines,
      commentEpoch,
      closeBottom,
    };
    return split ? <VirtualSplitDiff {...props} /> : <VirtualInlineDiff {...props} />;
  }

  return (
    <div className="select-text" style={{ minHeight: '100%' }}>
      <div data-diff-body>
        {diff.hunks.map((hunk, i) => {
          const { before, header: headerGap } = placeExpandGaps(gaps, i);
          const expandFirst = before.length > 0 && !!onExpand && i === 0;
          const props: HunkProps = {
            hunk,
            language,
            useWordDiff: useWord,
            hunkStage,
            hunkIndex: i,
            onHoverHunk: setHoverHunk,
            search,
            hovered: hoverHunk === i,
            flashLines,
            commentEpoch,
            flushTop: isChromeFlushTop(i) && !expandFirst,
            expandButtons: headerGap?.buttons,
            onExpand: onExpand && bindExpand(onExpand, headerGap?.staged),
            expandHunk: headerGap && headerGap.hunkIndex !== i ? headerGap.hunkIndex : undefined,
            expandHeight: headerGap ? expandRowHeight(headerGap.buttons) : undefined,
            lastExpand: !!headerGap && headerGap.at === lastGapAt,
          };
          return (
            <Fragment key={i}>
              {before.map((gap) =>
                onExpand ? (
                  <DiffChromeBar
                    key={`expand-${i}-${gap.staged ? 's' : 'u'}-${gap.buttons.join('-')}`}
                    split={split}
                    lead={!split}
                    buttons={gap.buttons}
                    hunkIndex={gap.hunkIndex}
                    onExpand={bindExpand(onExpand, gap.staged)}
                    className={expandChromeClass(gap.at === lastGapAt)}
                    style={rowStyle(expandRowHeight(gap.buttons))}
                  >
                    <UnmodifiedCaption hidden={gap.hidden} />
                  </DiffChromeBar>
                ) : null,
              )}
              {split ? <WrappedSplitHunk {...props} /> : <WrappedInlineHunk {...props} />}
            </Fragment>
          );
        })}
        {trailingExpandGaps(gaps, diff.hunks.length).map((g) => (
          <DiffChromeBar
            key={`expand-end-${g.staged ? 's' : 'u'}-${g.buttons.join('-')}`}
            split={split}
            lead={!split}
            buttons={g.buttons}
            hunkIndex={g.hunkIndex}
            onExpand={onExpand && bindExpand(onExpand, g.staged)}
            className={expandChromeClass(g.at === lastGapAt)}
            style={rowStyle(expandRowHeight(g.buttons))}
          >
            <UnmodifiedCaption hidden={g.hidden} />
          </DiffChromeBar>
        ))}
        {showEof && <WrappedEofRow closeBottom={closeBottom} split={split} />}
      </div>
    </div>
  );
}
