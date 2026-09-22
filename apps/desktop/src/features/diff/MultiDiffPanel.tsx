import type { FileDiff } from '@bayon/core';
import {
  Button,
  cn,
  Hint,
  Kbd,
  PaneEmpty,
  PaneHeader,
  Separator,
  Spinner,
  ToggleButton,
} from '@bayon/design-system';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  WholeWord,
  WrapText,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FileLabel } from '@/components/FileMenuLabel';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { useShortcuts } from '@/shared/useShortcuts';
import { DiffViewer } from './DiffViewer';
import { DiffIgnoreWhitespaceToggle, DiffViewToggle } from './DiffViewToggle';
import { assembleCommitPaint } from './diffPaint';
import { wrapUnavailable } from './diffShared';
import {
  stackedEndPad,
  stackedGap,
  stackedHeights,
  stackedIndexAt,
  stackedOffsetFromRoot,
} from './multiDiffScroll';
import {
  couldExpandDiff,
  type ExpansionKind,
  expandTextDiffHunk,
  splitFileLines,
} from './textDiffExpansion';

function fileKey(diff: { path: string; oldPath: string | null }): string {
  return `${diff.path}:${diff.oldPath ?? ''}`;
}

/**
 * Expand for one stacked file. The commit's file text costs an IPC read per
 * file, so a thirty-file stack would pay thirty up front — fetch on first use.
 * Until it lands the end-of-file bar stays hidden; the gaps between hunks come
 * from the hunk bounds alone.
 */
function useLazyExpand(repoPath: string, oid: string, diff: FileDiff) {
  const [lines, setLines] = useState<string[] | null>(null);
  const [live, setLive] = useState(diff);
  const loading = useRef(false);

  useEffect(() => {
    setLive(diff);
    setLines(null);
  }, [diff]);

  const loadLines = async (): Promise<string[] | null> => {
    if (loading.current) return null;
    loading.current = true;
    try {
      const text = await ipc.diffFileText(repoPath, diff.path, oid, false);
      if (text == null) return null;
      const next = splitFileLines(text);
      setLines(next);
      return next;
    } catch {
      return null;
    } finally {
      loading.current = false;
    }
  };

  const onExpand = async (hunkIndex: number, kind: ExpansionKind) => {
    const content = lines ?? (await loadLines());
    if (!content) return;
    setLive((current) => expandTextDiffHunk(current, hunkIndex, kind, content) ?? current);
  };

  return assembleCommitPaint(live, lines?.length ?? null, couldExpandDiff(diff), false, (h, k) => {
    void onExpand(h, k);
  });
}

function StackedFile({
  diff,
  index,
  selected,
  closed,
  onToggle,
  repoPath,
  oid,
}: {
  diff: FileDiff;
  index: number;
  selected: boolean;
  closed: boolean;
  onToggle: () => void;
  repoPath: string;
  oid: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null!);
  const paint = useLazyExpand(repoPath, oid, diff);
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
            selected ? 'bg-primary/10' : 'hover:bg-surface-raised',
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
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-faint">
            <span className="text-success">+{diff.additions}</span>{' '}
            <span className="text-danger">−{diff.deletions}</span>
          </span>
        </button>
      </div>
      {!closed && (
        <div ref={scrollRef} className="isolate max-h-[min(70vh,28rem)] overflow-auto">
          <DiffViewer
            diff={paint?.diff ?? diff}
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
  const closeMultiDiff = useUi((s) => s.closeMultiDiff);
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
  const [diffs, setDiffs] = useState<FileDiff[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [fileIndex, setFileIndex] = useState(0);
  const [endPad, setEndPad] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
  }, [path, oid, ignoreWhitespace]);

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
            <DiffViewToggle />
            <DiffIgnoreWhitespaceToggle />
            <Hint label={wordDiff ? 'Word diff on' : 'Word diff off'}>
              <ToggleButton
                pressed={wordDiff}
                aria-label="Toggle word diff"
                onClick={() => setWordDiff(!wordDiff)}
              >
                <WholeWord className="size-3.5" />
              </ToggleButton>
            </Hint>
            <Hint
              label={
                currentText && wrapUnavailable(currentText)
                  ? 'Wrapping is off for large files to keep scrolling smooth'
                  : wrapLines
                    ? 'Lines wrapped — click for horizontal scroll'
                    : 'Wrap long lines'
              }
            >
              <ToggleButton
                pressed={wrapLines}
                aria-label="Toggle line wrapping"
                disabled={!!currentText && wrapUnavailable(currentText)}
                onClick={() => setWrapLines(!wrapLines)}
              >
                <WrapText className="size-3.5" />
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
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Hint
              label={
                fileIndex <= 0 ? (
                  'At the first file'
                ) : (
                  <span className="flex items-center gap-1">
                    Previous file <Kbd>[</Kbd>
                  </span>
                )
              }
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Previous file"
                disabled={fileIndex <= 0}
                onClick={() => goFile(-1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
            </Hint>
            <span className="shrink-0 text-[10px] tabular-nums text-faint">
              {fileIndex + 1} of {fileCount}
            </span>
            <Hint
              label={
                fileIndex >= fileCount - 1 ? (
                  'At the last file'
                ) : (
                  <span className="flex items-center gap-1">
                    Next file <Kbd>]</Kbd>
                  </span>
                )
              }
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Next file"
                disabled={fileIndex >= fileCount - 1}
                onClick={() => goFile(1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </Hint>
          </Fragment>
        )}
        <div className="ml-auto flex items-center">
          <Hint
            label={
              <span className="flex items-center gap-1">
                Close <Kbd>Esc</Kbd>
              </span>
            }
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close multi-diff"
              onClick={closeMultiDiff}
            >
              <X className="size-4" />
            </Button>
          </Hint>
        </div>
      </PaneHeader>

      {loading ? (
        <div className="flex h-full items-center justify-center">
          <Spinner className="size-5" />
        </div>
      ) : error ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
          <p className="max-w-md text-center text-sm text-danger [overflow-wrap:anywhere]">
            {error}
          </p>
        </div>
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
              />
            );
          })}
          {endPad > 0 && <div aria-hidden className="shrink-0" style={{ height: endPad }} />}
        </div>
      )}
    </div>
  );
}
