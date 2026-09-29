import type { FileDiff } from '@bayon/core';
import {
  Button,
  cn,
  Hint,
  PaneEmpty,
  PaneHeader,
  Separator,
  Stepper,
  ToggleButton,
} from '@bayon/design-system';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, FileText } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FileLabel } from '@/components/FileMenuLabel';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { useShortcuts } from '@/shared/useShortcuts';
import { DiffOptionsToolbar } from './DiffOptionsToolbar';
import { DiffLoadError, DiffLoading } from './DiffViewChrome';
import { DiffViewer } from './DiffViewer';
import { useDiffDocument } from './diffDocument';
import { assembleCommitPaint } from './diffPaint';
import { commitEmbedSides, fileStepHints, wrapUnavailable } from './diffShared';
import {
  stackedEndPad,
  stackedGap,
  stackedHeights,
  stackedIndexAt,
  stackedOffsetFromRoot,
} from './multiDiffScroll';
import { couldExpandDiff } from './textDiffExpansion';

function fileKey(diff: { path: string; oldPath: string | null }): string {
  return `${diff.path}:${diff.oldPath ?? ''}`;
}

function StackedFile({
  diff,
  index,
  selected,
  closed,
  onToggle,
  repoPath,
  oid,
  ignoreWhitespace,
  wholeFile,
}: {
  diff: FileDiff;
  index: number;
  selected: boolean;
  closed: boolean;
  onToggle: () => void;
  repoPath: string;
  oid: string;
  ignoreWhitespace: boolean;
  wholeFile: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null!);
  const doc = useDiffDocument({
    repoPath,
    target: { path: diff.path, oid, oldPath: diff.oldPath },
    wholeFile,
    ignoreWhitespace,
    text: 'lazy',
    source: diff,
  });
  const paint = assembleCommitPaint(
    doc.shown,
    doc.lineCount,
    doc.expandable,
    wholeFile,
    doc.expand,
  );
  return (
    <section
      data-multi-index={index}
      className={cn('min-w-0 shrink-0 border-b border-border-subtle', index > 0 && 'border-t')}
    >
      <div className="sticky top-0 z-[1] bg-surface">
        <button
          type="button"
          data-multi-header
          aria-expanded={!closed}
          aria-label={`${closed ? 'Expand' : 'Collapse'} ${diff.path}`}
          className={cn(
            'flex w-full items-center gap-2 px-3 py-1.5 text-left',
            selected ? 'bg-list-selected' : 'hover:bg-list-hover',
            !closed && 'border-b border-border-subtle',
          )}
          onClick={onToggle}
        >
          <ChevronRight
            aria-hidden
            className={cn(
              'size-3.5 shrink-0 text-faint transition-transform',
              !closed && 'rotate-90',
            )}
          />
          <FileLabel path={diff.path} />
          <DiffStat
            additions={diff.additions}
            deletions={diff.deletions}
            className="shrink-0 font-mono text-[11px] text-faint"
          />
        </button>
      </div>
      {!closed && (
        <div ref={scrollRef} className="isolate max-h-[min(70vh,28rem)] overflow-auto">
          <DiffViewer
            diff={paint?.diff ?? diff}
            embedSides={commitEmbedSides(doc.lines)}
            expand={paint?.expand ?? null}
            scrollRef={scrollRef}
          />
        </div>
      )}
    </section>
  );
}

/**
 * Cursor-style stacked diffs for one commit (parent → commit).
 * Lives in the File dock so the Graph selection stays visible.
 */
export function MultiDiffPanel({ oid }: { oid: string }) {
  const path = useRepo((s) => s.repo?.path) ?? '';
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const [diffs, setDiffs] = useState<FileDiff[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [fileIndex, setFileIndex] = useState(0);
  const [endPad, setEndPad] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const wholeAvailable = diffs.some(couldExpandDiff);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const jumpRaf = useRef(0);
  const jumpingTo = useRef<number | null>(null);
  const fileIndexRef = useRef(0);
  fileIndexRef.current = fileIndex;

  useEffect(() => {
    if (!path || !oid) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCollapsed(new Set());
    setFileIndex(0);
    void ipc
      .diffCommit(path, oid, undefined, ignoreWhitespace)
      .then((result) => {
        if (cancelled) return;
        setDiffs(result);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(String((err as { message?: string }).message ?? err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, oid, ignoreWhitespace, reloadKey]);

  const fileCount = diffs.length;
  const allCollapsed = fileCount > 0 && collapsed.size >= fileCount;
  const current = diffs[fileIndex];
  const currentText = current && !current.isBinary && !current.isImage ? current : null;

  const toggleFile = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const jumpTo = (index: number) => {
    if (index < 0 || index >= diffs.length) return;
    jumpingTo.current = index;
    setFileIndex(index);
    const picked = diffs[index];
    if (picked) {
      const key = fileKey(picked);
      setCollapsed((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
    cancelAnimationFrame(jumpRaf.current);
    jumpRaf.current = requestAnimationFrame(() => {
      const root = scrollRef.current;
      const section = root?.querySelector<HTMLElement>(`[data-multi-index="${index}"]`);
      const header = section?.querySelector<HTMLElement>('[data-multi-header]');
      if (!root || !section || !header) {
        jumpingTo.current = null;
        return;
      }
      const top = stackedOffsetFromRoot(root, index);
      if (Math.abs(root.scrollTop - top) >= 2) root.scrollTo({ top });
      requestAnimationFrame(() => {
        jumpingTo.current = null;
      });
      header.classList.remove('animate-locate');
      void header.offsetWidth;
      header.classList.add('animate-locate');
      header.addEventListener('animationend', () => header.classList.remove('animate-locate'), {
        once: true,
      });
    });
  };

  const goFile = (direction: 1 | -1) =>
    jumpTo((jumpingTo.current ?? fileIndexRef.current) + direction);
  const goFileRef = useRef(goFile);
  goFileRef.current = goFile;
  useShortcuts([
    { combo: '[', handler: () => goFileRef.current(-1), skipInInput: true },
    { combo: ']', handler: () => goFileRef.current(1), skipInInput: true },
  ]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root || fileCount === 0) return;
    const sync = () => {
      if (jumpingTo.current != null) return;
      const current = stackedIndexAt(
        stackedHeights(root),
        stackedGap(root),
        root.scrollTop,
        root.scrollHeight - root.clientHeight,
      );
      setFileIndex((prev) => (prev === current ? prev : current));
    };
    root.addEventListener('scroll', sync, { passive: true });
    return () => {
      root.removeEventListener('scroll', sync);
      cancelAnimationFrame(jumpRaf.current);
      jumpingTo.current = null;
    };
  }, [fileCount, oid]);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || fileCount === 0) return;
    const update = () => {
      const heights = stackedHeights(root);
      const last = heights[heights.length - 1] ?? 0;
      setEndPad(stackedEndPad(root.clientHeight, last, stackedGap(root)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    for (const el of root.querySelectorAll('[data-multi-index]')) ro.observe(el);
    return () => ro.disconnect();
  }, [fileCount, collapsed, loading]);

  return (
    <div className="flex h-full flex-col bg-transparent">
      <PaneHeader>
        {!loading && !error && fileCount > 0 && (
          <Fragment>
            <DiffOptionsToolbar wrapUnavailable={!!currentText && wrapUnavailable(currentText)} />
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Hint
              label={
                !wholeAvailable
                  ? 'Whole file is unavailable for this diff'
                  : fullFileDiff
                    ? 'Whole file shown — click for changes only'
                    : 'Show whole file'
              }
            >
              <ToggleButton
                pressed={fullFileDiff}
                aria-label="Toggle whole file view"
                disabled={!wholeAvailable}
                onClick={() => setFullFileDiff(!fullFileDiff)}
              >
                <FileText className="size-3.5" />
              </ToggleButton>
            </Hint>
            <Hint label={allCollapsed ? 'Expand all' : 'Collapse all'}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={allCollapsed ? 'Expand all' : 'Collapse all'}
                onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(diffs.map(fileKey)))}
              >
                {allCollapsed ? (
                  <ChevronsUpDown className="size-3.5" />
                ) : (
                  <ChevronsDownUp className="size-3.5" />
                )}
              </Button>
            </Hint>
          </Fragment>
        )}
        {!loading && !error && fileCount > 0 && (
          <div className="ml-auto flex items-center gap-2">
            <Stepper
              noun="File"
              index={fileIndex}
              count={fileCount}
              onStep={goFile}
              {...fileStepHints(fileIndex, fileCount)}
            />
          </div>
        )}
      </PaneHeader>

      {loading ? (
        <DiffLoading />
      ) : error ? (
        <DiffLoadError error={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : diffs.length === 0 ? (
        <PaneEmpty
          icon={<FileText />}
          title="No changes"
          description="This commit did not change any files."
        />
      ) : (
        <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-island overflow-y-auto">
          {diffs.map((diff, index) => {
            const key = fileKey(diff);
            return (
              <StackedFile
                key={key}
                diff={diff}
                index={index}
                selected={index === fileIndex}
                closed={collapsed.has(key)}
                onToggle={() => toggleFile(key)}
                repoPath={path}
                oid={oid}
                ignoreWhitespace={ignoreWhitespace}
                wholeFile={fullFileDiff && !collapsed.has(key)}
              />
            );
          })}
          {endPad > 0 && <div aria-hidden className="shrink-0" style={{ height: endPad }} />}
        </div>
      )}
    </div>
  );
}
