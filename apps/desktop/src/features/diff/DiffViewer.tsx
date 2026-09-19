import type { DiffHunk, DiffLine, FileDiff } from '@angkorgit/core';
import { Button, cn, overlayTint, PaneEmpty } from '@angkorgit/design-system';
import { CircleAlert, FileText } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { useUi } from '@/features/ui/store';
import { languageOf } from '@/shared/highlight';
import { changeRegionLines } from './DiffMinimap';
import {
  CodeLine,
  gutter,
  lineBg,
  pairHunkLines,
  prepareCommentStates,
  type SearchRanges,
  wrapUnavailable,
} from './diffShared';
import { isGatedLargeTextDiff, revealLargeDiff } from './largeTextDiff';
import {
  attachesToHunkHeader,
  type ExpansionKind,
  expansionRows,
  unmodifiedLabel,
} from './textDiffExpansion';
import {
  ExpandBar,
  expandRowHeight,
  flattenInlineDiff,
  flattenSplitDiff,
  isDiffFullyExpanded,
  type LineMenuInfo,
  VirtualInlineDiff,
  VirtualSplitDiff,
  virtualDiffKey,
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
        'sticky left-0 flex items-stretch bg-surface-raised',
        flushTop ? 'border-b border-border-subtle' : 'border-y border-border-subtle',
        overlayTint(!!hovered),
      )}
      style={expandHeight ? { minHeight: expandHeight } : undefined}
    >
      {expand}
      <div className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1">
        <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-info">
          {hunk.header}
        </span>
        {actions}
      </div>
    </div>
  );
}

function EofGutter() {
  return (
    <span className="w-10 shrink-0 select-none border-r border-border-subtle pr-1.5 text-right font-mono text-[10px] leading-5 text-faint">
      EOF
    </span>
  );
}

function WrappedEofRow({ split }: { split: boolean }) {
  if (split) {
    return (
      <div className="flex h-5 border-t border-border-subtle bg-surface">
        <div className="flex w-1/2 border-r border-border-subtle">
          <EofGutter />
        </div>
        <div className="flex w-1/2">
          <EofGutter />
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-5 border-t border-border-subtle bg-surface">
      <EofGutter />
      <EofGutter />
    </div>
  );
}

function searchTint(line: DiffLine | null, search?: SearchRanges): React.CSSProperties | undefined {
  const ranges = line ? search?.get(line) : undefined;
  if (!ranges) return undefined;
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
          style={searchTint(line, search)}
          data-search-current={isCurrent(line, search)}
        >
          <span className="w-10 shrink-0 select-none border-r border-border-subtle pr-1.5 text-right font-mono text-[10px] leading-5 text-faint">
            {gutter(line.oldLineNo)}
          </span>
          <span className="w-10 shrink-0 select-none border-r border-border-subtle pr-1.5 text-right font-mono text-[10px] leading-5 text-faint">
            {gutter(line.newLineNo)}
          </span>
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
                (!!hovered || (!!pair.left && flashLines?.has(pair.left))) &&
                  pair.left?.kind === 'deletion',
              ),
            )}
            style={searchTint(pair.left, search)}
            data-search-current={isCurrent(pair.left, search)}
          >
            <span className="w-10 shrink-0 select-none border-r border-border-subtle pr-1.5 text-right font-mono text-[10px] leading-5 text-faint">
              {pair.left ? gutter(pair.left.oldLineNo) : ''}
            </span>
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
                (!!hovered || (!!pair.right && flashLines?.has(pair.right))) &&
                  pair.right?.kind === 'addition',
              ),
            )}
            style={searchTint(pair.right, search)}
            data-search-current={isCurrent(pair.right, search)}
          >
            <span className="w-10 shrink-0 select-none border-r border-border-subtle pr-1.5 text-right font-mono text-[10px] leading-5 text-faint">
              {pair.right ? gutter(pair.right.newLineNo) : ''}
            </span>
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

export function LargeTextBlankslate({
  noun,
  action,
  onShow,
}: {
  noun: string;
  action: string;
  onShow: () => void;
}) {
  return (
    <div className="flex h-full min-h-64 flex-col items-center justify-center gap-4 px-6">
      <CircleAlert className="size-10 text-faint" aria-hidden />
      <div className="max-w-md text-center">
        <p className="text-sm text-foreground">
          The {noun} is too large to be displayed by default.
        </p>
        <p className="mt-1 text-sm text-muted">
          You can try to show it anyway, but performance may be negatively impacted.
        </p>
      </div>
      <Button variant="outline" onClick={onShow}>
        {action}
      </Button>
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
}: {
  diff: FileDiff;
  scrollRef?: React.RefObject<HTMLDivElement>;
  hunkActions?: (hunkIndex: number) => React.ReactNode;
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  newLineCount?: number | null;
  flashChangeIndex?: number | null;
}) {
  const diffView = useUi((s) => s.diffView);
  const useWord = useUi((s) => s.wordDiff);
  const wrapLines = useUi((s) => s.wrapLines);
  const language = languageOf(diff.path);
  const [, setRevealed] = useState(0);
  const gated = isGatedLargeTextDiff(diff);
  const [commentEpoch, setCommentEpoch] = useState(0);
  useEffect(() => {
    if (gated) return;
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
  }, [diff, language, gated]);
  const split = diffView === 'split';
  const wrap = wrapLines && !wrapUnavailable(diff);
  const showExpand = !!onExpand && newLineCount != null;
  const gaps =
    !gated && showExpand && newLineCount != null ? expansionRows(diff, newLineCount) : [];
  const showEof = isDiffFullyExpanded(diff, newLineCount);

  const [hoverHunk, setHoverHunk] = useState<number | null>(null);
  const flashLines =
    flashChangeIndex != null ? changeRegionLines(diff, diffView, flashChangeIndex) : null;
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
  if (gated) {
    return (
      <LargeTextBlankslate
        noun="diff"
        action="Show Diff"
        onShow={() => {
          revealLargeDiff(diff.path);
          setRevealed((n) => n + 1);
        }}
      />
    );
  }

  if (!wrap && scrollRef) {
    const props = {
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
    };
    const expansionLineCount = newLineCount;
    return split ? (
      <VirtualSplitDiff
        key={virtualDiffKey('split', diff, expansionLineCount)}
        {...props}
        rows={flattenSplitDiff(diff, expansionLineCount)}
      />
    ) : (
      <VirtualInlineDiff
        key={virtualDiffKey('inline', diff, expansionLineCount)}
        {...props}
        rows={flattenInlineDiff(diff, expansionLineCount)}
      />
    );
  }

  return (
    <div className="select-text">
      {diff.hunks.map((hunk, i) => {
        const gap = gaps.find((g) => g.at === i);
        const onHeader = gap ? attachesToHunkHeader(gap.buttons) : false;
        const props: HunkProps = {
          hunk,
          language,
          useWordDiff: useWord,
          actions: actions?.(i),
          search,
          hovered: hoverHunk === i,
          flashLines,
          commentEpoch,
          flushTop: i === 0 && !(gap && !onHeader && onExpand),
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
                className={cn(
                  'flex bg-surface-raised',
                  i === 0 ? 'border-b border-border-subtle' : 'border-y border-border-subtle',
                )}
                style={{ height: expandRowHeight(gap.buttons) }}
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
            className={cn(
              'flex bg-surface-raised',
              showEof ? 'border-t border-border-subtle' : 'border-y border-border-subtle',
            )}
            style={{ height: expandRowHeight(g.buttons) }}
          >
            <ExpandBar hunkIndex={g.hunkIndex} buttons={g.buttons} onExpand={onExpand!} />
            <span className="flex items-center px-3 font-mono text-[10px] leading-5 text-faint">
              {unmodifiedLabel(g.hidden)}
            </span>
          </div>
        ))}
      {showEof && <WrappedEofRow split={split} />}
    </div>
  );
}
