import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import { cn, overlayTint, PaneEmpty } from '@angkorgit/design-system';
import { FileText } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { useUi } from '@/features/ui/store';
import { languageOf } from '@/shared/highlight';
import { changeRegionLines } from './DiffMinimap';
import {
  DiffGutter,
  eofRule,
  HEADER_H,
  hunkHeaderTextClass,
  hunkRule,
  LINE_H,
  rowStyle,
  seam,
} from './diffRow';
import {
  CodeLine,
  gutter,
  lineBg,
  pairHunkLines,
  prepareCommentStates,
  type SearchRanges,
  wrapUnavailable,
} from './diffShared';
import {
  attachesToHunkHeader,
  type ExpansionKind,
  expansionRows,
  unmodifiedLabel,
} from './textDiffExpansion';
import {
  ExpandBar,
  expandRowHeight,
  isChromeFlushTop,
  isDiffFullyExpanded,
  type LineMenuInfo,
  VirtualInlineDiff,
  VirtualSplitDiff,
} from './VirtualDiff';

interface HunkProps {
  hunk: DiffHunk;
  language: string | null;
  useWordDiff: boolean;
  actions?: React.ReactNode;
  search?: SearchRanges;
  expand?: React.ReactNode;
  expandHeight?: number;
  hovered?: boolean;
  flashLines?: Set<DiffLine> | null;
  commentEpoch?: number;
  flushTop?: boolean;
}

function HunkHeader({
  hunk,
  actions,
  expand,
  expandHeight,
  hovered,
  flushTop,
}: {
  hunk: DiffHunk;
  actions?: React.ReactNode;
  expand?: React.ReactNode;
  expandHeight?: number;
  hovered?: boolean;
  /** First hunk sits under the file header — skip the top rule so the seam stays one line. */
  flushTop?: boolean;
}) {
  return (
    <div
      className={cn(
        'sticky left-0 flex items-stretch',
        hunkRule(!!flushTop),
        overlayTint(!!hovered),
      )}
      style={rowStyle(expandHeight != null ? Math.max(HEADER_H, expandHeight) : HEADER_H)}
    >
      {expand}
      <div className="flex min-w-0 flex-1 items-center gap-2 px-3">
        <span className={hunkHeaderTextClass}>{hunk.header}</span>
        {actions}
      </div>
    </div>
  );
}

function WrappedEofRow({ split, closeBottom }: { split: boolean; closeBottom?: boolean }) {
  if (split) {
    return (
      <div className={cn('flex', eofRule(closeBottom))} style={rowStyle()}>
        <div className="flex w-1/2 border-r border-border-subtle">
          <DiffGutter text="EOF" className="border-r border-border-subtle" />
        </div>
        <div className="flex w-1/2">
          <DiffGutter text="EOF" className="border-r border-border-subtle" />
        </div>
      </div>
    );
  }
  return (
    <div className={cn('flex', eofRule(closeBottom))} style={rowStyle()}>
      <DiffGutter text="EOF" className="border-r border-border-subtle" />
      <DiffGutter text="EOF" className="border-r border-border-subtle" />
    </div>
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
  actions,
  search,
  expand,
  expandHeight,
  hovered,
  flashLines,
  commentEpoch,
  flushTop,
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

  return (
    <div>
      <HunkHeader
        hunk={hunk}
        actions={actions}
        expand={expand}
        expandHeight={expandHeight}
        hovered={hovered}
        flushTop={flushTop}
      />
      {hunk.lines.map((line, i) => (
        <div
          key={i}
          className={cn(
            'relative flex',
            lineBg(line.kind),
            overlayTint(!!hovered || !!flashLines?.has(line)),
          )}
          style={{ minHeight: LINE_H, ...searchTint(line, search) }}
          data-search-current={isCurrent(line, search)}
        >
          <DiffGutter text={gutter(line.oldLineNo)} className="border-r border-border-subtle" />
          <DiffGutter text={gutter(line.newLineNo)} className="border-r border-border-subtle" />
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
      ))}
    </div>
  );
}

function WrappedSplitHunk({
  hunk,
  language,
  useWordDiff,
  actions,
  search,
  expand,
  expandHeight,
  hovered,
  flashLines,
  commentEpoch,
  flushTop,
}: HunkProps) {
  const pairs = pairHunkLines(hunk);
  return (
    <div>
      <HunkHeader
        hunk={hunk}
        actions={actions}
        expand={expand}
        expandHeight={expandHeight}
        hovered={hovered}
        flushTop={flushTop}
      />
      {pairs.map((pair, i) => (
        <div key={i} className="flex">
          <div
            className={cn(
              'relative flex w-1/2 border-r border-border-subtle',
              pair.left
                ? lineBg(pair.left.kind === 'context' ? 'context' : 'deletion')
                : 'bg-surface-raised',
              overlayTint(
                !!(
                  (!!hovered || (!!pair.left && flashLines?.has(pair.left))) &&
                  pair.left?.kind === 'deletion'
                ),
              ),
            )}
            style={{ minHeight: LINE_H, ...searchTint(pair.left, search) }}
            data-search-current={isCurrent(pair.left, search)}
          >
            <DiffGutter
              text={pair.left ? gutter(pair.left.oldLineNo) : ''}
              className="border-r border-border-subtle"
            />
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
          <div
            className={cn(
              'relative flex w-1/2',
              pair.right
                ? lineBg(pair.right.kind === 'context' ? 'context' : 'addition')
                : 'bg-surface-raised',
              overlayTint(
                !!(
                  (!!hovered || (!!pair.right && flashLines?.has(pair.right))) &&
                  pair.right?.kind === 'addition'
                ),
              ),
            )}
            style={{ minHeight: LINE_H, ...searchTint(pair.right, search) }}
            data-search-current={isCurrent(pair.right, search)}
          >
            <DiffGutter
              text={pair.right ? gutter(pair.right.newLineNo) : ''}
              className="border-r border-border-subtle"
            />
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
      ))}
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
  hunkActions,
  onLineContextMenu,
  search,
  onExpand,
  newLineCount,
  flashChangeIndex = null,
  closeBottom = false,
}: {
  diff: FileDiff;
  scrollRef?: React.RefObject<HTMLDivElement>;
  hunkActions?: (hunkIndex: number) => React.ReactNode;
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  newLineCount?: number | null;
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
  const showExpand = !!onExpand && newLineCount != null;
  const gaps = showExpand && newLineCount != null ? expansionRows(diff, newLineCount) : [];
  const showEof = isDiffFullyExpanded(diff, newLineCount);

  const [hoverHunk, setHoverHunk] = useState<number | null>(null);
  const flashLines =
    flashChangeIndex != null
      ? changeRegionLines(diff, diffView, flashChangeIndex, newLineCount)
      : null;
  const actions = hunkActions
    ? (i: number) => (
        <span
          onMouseEnter={() => setHoverHunk(i)}
          onMouseLeave={() => setHoverHunk(null)}
          onFocusCapture={() => setHoverHunk(i)}
          onBlurCapture={() => setHoverHunk(null)}
        >
          {hunkActions(i)}
        </span>
      )
    : undefined;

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
      newLineCount,
      language,
      useWordDiff: useWord,
      scrollRef,
      hunkActions: actions,
      onLineContextMenu,
      search,
      onExpand: showExpand ? onExpand : undefined,
      hoverHunk,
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
          const gap = gaps.find((g) => g.at === i);
          const onHeader = gap ? attachesToHunkHeader(gap.buttons) : false;
          const expandFirst = !!(gap && !onHeader && onExpand && i === 0);
          const props: HunkProps = {
            hunk,
            language,
            useWordDiff: useWord,
            actions: actions?.(i),
            search,
            hovered: hoverHunk === i,
            flashLines,
            commentEpoch,
            flushTop: isChromeFlushTop(i) && !expandFirst,
            expand:
              onHeader && onExpand && gap ? (
                <ExpandBar hunkIndex={gap.hunkIndex} buttons={gap.buttons} onExpand={onExpand} />
              ) : undefined,
            expandHeight: onHeader && gap ? expandRowHeight(gap.buttons) : undefined,
          };
          return (
            <Fragment key={i}>
              {gap && !onHeader && onExpand && (
                <div
                  className={cn('flex', hunkRule(isChromeFlushTop(i)))}
                  style={rowStyle(expandRowHeight(gap.buttons))}
                >
                  <ExpandBar hunkIndex={gap.hunkIndex} buttons={gap.buttons} onExpand={onExpand} />
                  <span className="flex items-center px-3 font-mono text-[10px] leading-5 text-faint">
                    {unmodifiedLabel(gap.hidden)}
                  </span>
                </div>
              )}
              {split ? <WrappedSplitHunk {...props} /> : <WrappedInlineHunk {...props} />}
            </Fragment>
          );
        })}
        {gaps
          .filter((g) => g.at === diff.hunks.length)
          .map((g) => (
            <div
              key={`expand-end-${g.buttons.join('-')}`}
              className={cn('flex', showEof ? seam('top') : hunkRule(false, closeBottom))}
              style={rowStyle(expandRowHeight(g.buttons))}
            >
              <ExpandBar hunkIndex={g.hunkIndex} buttons={g.buttons} onExpand={onExpand!} />
              <span className="flex items-center px-3 font-mono text-[10px] leading-5 text-faint">
                {unmodifiedLabel(g.hidden)}
              </span>
            </div>
          ))}
        {showEof && <WrappedEofRow split={split} closeBottom={closeBottom} />}
      </div>
    </div>
  );
}
