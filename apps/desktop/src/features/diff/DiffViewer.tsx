import {
  type FileDiff,
  isAudioDiff,
  isFontDiff,
  isOneSidedDiff,
  isPdfDiff,
  isVideoDiff,
  markMovedLines,
} from '@bayon/core';
import { Button, PaneEmpty } from '@bayon/design-system';
import { FileText } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { logger } from '@/core/logger';
import { type DiffViewContext, diffViewChrome } from '@/features/file-view/fileViewContext';
import { useSettings } from '@/features/settings/store';
import type { DiffViewMode } from '@/features/ui/store';
import { useUi } from '@/features/ui/store';
import { type DesktopHighlightLine, isDesktop, reuseHighlightRuns } from '@/shared/highlight';
import { useFileLanguage } from '@/shared/useFileLanguage';
import { AudioDiff } from './AudioDiff';
import { diffPerfSubject } from './diffPerf';
import type { DiffExpand } from './document/diffPaint';
import { FontDiff } from './FontDiff';
import { ImageDiff } from './ImageDiff';
import { useDiffView } from './layout/useDiffView';
import {
  buildFlatDiff,
  changeRegionLinesFromRows,
  type ExpandChrome,
  type FlatRow,
} from './model/flatDiff';
import { PdfDiff } from './PdfDiff';
import type { HunkStage } from './render/diffChrome';
import { diffGutterDigits } from './render/diffRow';
import {
  diffHighlightLines,
  type EmbedFileSides,
  embedStamp,
  prepareCommentStates,
  type SearchRanges,
  wrapUnavailable,
} from './render/diffShared';
import { type LineMenuInfo, VirtualInlineDiff, VirtualSplitDiff } from './render/VirtualDiff';
import { VideoDiff } from './VideoDiff';

export type { HunkStage };

export function DiffViewer({
  diff,
  context,
  onChangeOffsets,
  scrollRef,
  viewportRef,
  hunkStage,
  onLineContextMenu,
  search,
  expand = null,
  rows: rowsProp,
  view,
  flashChangeIndex = null,
  closeBottom = false,
  onOpenBinary,
  embedSides = null,
  gutterDigitsHint = 2,
}: {
  diff: FileDiff;
  context?: DiffViewContext;
  onChangeOffsets?: (offsets: number[]) => void;
  /** Scroll parent. Text diffs virtualize against it; without one there is nothing to paint. */
  scrollRef?: React.RefObject<HTMLDivElement>;
  /** Shared vertical viewport when this file is a section in a continuous stack. */
  viewportRef?: React.RefObject<HTMLDivElement>;
  hunkStage?: HunkStage;
  onLineContextMenu?: (event: React.MouseEvent, info: LineMenuInfo) => void;
  search?: SearchRanges;
  /** One Expand paint interface — gaps + eof + handler. */
  expand?: DiffExpand | null;
  /** Resolved layout from the caller that projects rows and paints the minimap. */
  view?: DiffViewMode;
  /** Prebuilt FlatDiff from the paint seam (virtual path). */
  rows?: FlatRow[];
  flashChangeIndex?: number | null;
  /** Neighbor below draws a top rule — last chrome omits its bottom when flush. */
  closeBottom?: boolean;
  /** Working-copy binary only. History would open the current file, not that blob. */
  onOpenBinary?: () => void;
  /** Full-file lines so a hunk inside script or style keeps the opener's language. */
  embedSides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null;
  /** Original coordinates keep filtered and expanded views from narrowing the gutter. */
  gutterDigitsHint?: number;
}) {
  const renderStarted = performance.now();
  const purpose = context?.purpose ?? 'review';
  const comparison = useUi((s) =>
    purpose === 'working' ? s.ignoreWhitespaceWorking : s.ignoreWhitespace,
  );
  const viewChrome = diffViewChrome(purpose, comparison);
  const movedStarted = performance.now();
  const movedStats = markMovedLines(diff);
  const movedMs = performance.now() - movedStarted;
  const resolvedView = useDiffView(scrollRef, diff);
  const diffView = view ?? resolvedView;
  const useWord = useUi((s) => s.wordDiff);
  // A one-sided file has no counterpart line, so there is nothing to compare inside a line.
  const useWordDiff = useWord && !isOneSidedDiff(diff);
  const wrapLines = useUi((s) => s.wrapLines);
  const language = useFileLanguage(diff.path);
  const associations = useSettings((state) => state.fileAssociations);
  const embedKey = embedStamp(language, embedSides);
  const previousHighlight = useRef<readonly DesktopHighlightLine[]>([]);
  const highlightStarted = performance.now();
  const desktopLines = useMemo(() => {
    if (!isDesktop()) return null;
    const next = diffHighlightLines(diff, language, embedSides, associations);
    reuseHighlightRuns(previousHighlight.current, next);
    previousHighlight.current = next;
    return next;
  }, [diff, embedKey, language, associations]);
  const highlightPrepareMs = performance.now() - highlightStarted;
  const [commentEpoch, setCommentEpoch] = useState(0);
  const wrap = wrapLines && !wrapUnavailable(diff);
  const previousPaint = useRef({ diff, readingKey: context?.readingKey, retained: false });
  if (previousPaint.current.diff !== diff) {
    previousPaint.current = { diff, readingKey: context?.readingKey, retained: false };
  } else if (previousPaint.current.readingKey !== context?.readingKey) {
    previousPaint.current = { diff, readingKey: context?.readingKey, retained: true };
  }
  const retainedPaint = previousPaint.current.retained;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void logger.perf('diff.paint', {
        ...diffPerfSubject(context?.readingKey, diff.path),
        viewMode: diffView,
        wordDiff: useWordDiff,
        wrap,
        retainedPaint,
        render_started_ms: Math.round(renderStarted),
        at_ms: Math.round(performance.now()),
        moved_ms: Math.round(movedMs * 100) / 100,
        highlight_prepare_ms: Math.round(highlightPrepareMs * 100) / 100,
        render_to_frame_ms: Math.round(performance.now() - renderStarted),
        hunks: diff.hunks.length,
        lines: diff.hunks.reduce((count, hunk) => count + hunk.lines.length, 0),
        ...movedStats,
      });
    });
    return () => cancelAnimationFrame(frame);
    // Log target/content and view changes, rather than every hover or highlight chunk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diff, context?.readingKey, diffView, useWordDiff, wrap, retainedPaint]);
  useEffect(() => {
    if (isDesktop()) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      if (prepareCommentStates(diff, language, embedSides, associations))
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
  }, [diff, embedKey, language, associations]);
  const split = diffView === 'split';
  const chrome: ExpandChrome = expand ? { gaps: expand.gaps, eof: expand.eof } : null;
  const [hoverHunk, setHoverHunk] = useState<number | null>(null);
  const embedList: readonly (EmbedFileSides | null)[] = !embedSides
    ? []
    : Array.isArray(embedSides)
      ? embedSides
      : [embedSides as EmbedFileSides];
  const fullLineCount = Math.max(
    0,
    ...embedList.map((side) => Math.max(side?.oldLines?.length ?? 0, side?.newLines?.length ?? 0)),
  );
  const digitCount = Math.max(gutterDigitsHint, diffGutterDigits(diff, fullLineCount));
  const gutterKey = context?.readingKey ?? diff.path;
  const reservedGutter = useRef({ key: gutterKey, digits: digitCount });
  if (reservedGutter.current.key !== gutterKey)
    reservedGutter.current = { key: gutterKey, digits: digitCount };
  else reservedGutter.current.digits = Math.max(reservedGutter.current.digits, digitCount);

  if (diff.isImage) return <ImageDiff diff={diff} />;
  if (isPdfDiff(diff)) return <PdfDiff diff={diff} />;
  if (isFontDiff(diff)) return <FontDiff diff={diff} />;
  if (isAudioDiff(diff)) return <AudioDiff diff={diff} context={context} />;
  if (isVideoDiff(diff)) return <VideoDiff diff={diff} context={context} />;
  if (diff.isBinary) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="Binary file"
        description="There is no text diff for this file."
      >
        {onOpenBinary ? (
          <Button size="sm" onClick={onOpenBinary}>
            Open file
          </Button>
        ) : null}
      </PaneEmpty>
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
  if (!scrollRef) return null;

  const rows = rowsProp ?? buildFlatDiff(diff, diffView, chrome);
  const flashLines =
    flashChangeIndex != null ? changeRegionLinesFromRows(rows, flashChangeIndex) : null;
  const props = {
    gutterDigits: reservedGutter.current.digits,
    diff,
    readingKey: context?.readingKey,
    onChangeOffsets,
    rows,
    chrome,
    language,
    useWordDiff,
    scrollRef,
    viewportRef,
    hunkStage: viewChrome.staging ? hunkStage : undefined,
    ...viewChrome,
    onLineContextMenu,
    search,
    onExpand: expand?.onExpand,
    hoverHunk,
    onHoverHunk: setHoverHunk,
    flashLines,
    commentEpoch,
    closeBottom,
    desktopLines,
    wrap,
  };
  return split ? <VirtualSplitDiff {...props} /> : <VirtualInlineDiff {...props} />;
}
