import type { FileDiff } from '@bayon/core';
import { type CSSProperties, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FileViewHeader } from '@/features/file-view/FileViewHeader';
import { diffViewContext } from '@/features/file-view/fileViewContext';
import type { DiffViewMode } from '@/features/ui/store';
import { DiffLoadError, DiffLoading } from './DiffViewChrome';
import { DiffViewer } from './DiffViewer';
import { useDiffDocument } from './document/diffDocument';
import { assembleCommitPaint } from './document/diffPaint';
import { LINE_H } from './layout/rowMetrics';
import { DIFF_STACK_LAYOUT_EVENT, stackedOffsetFromRoot } from './multiDiffScroll';
import { commitEmbedSides } from './render/diffShared';

interface MultiDiffFileProps {
  diff: FileDiff;
  /** Resolved by the stack so file offsets and the painter agree on one mode. */
  view: DiffViewMode;
  index: number;
  selected: boolean;
  closed: boolean;
  active?: boolean;
  loaded?: boolean;
  error?: string;
  onRetry?: () => void;
  onToggle: () => void;
  onOpenFollow: (kind: 'history' | 'blame', rev?: string | null) => void;
  repoPath: string;
  oid: string;
  ignoreWhitespace: boolean;
  wholeFile: boolean;
  viewportRef: React.RefObject<HTMLDivElement>;
  onChangeOffsets: (index: number, offsets: number[]) => void;
  flashChangeIndex: number | null;
}

export function estimatedFileBody(diff: Pick<FileDiff, 'additions' | 'deletions'>): number {
  return LINE_H * Math.max(8, Math.min(40, diff.additions + diff.deletions));
}

/** Shells retain geometry; offscreen files own neither a document hook nor a painter. */
export function MultiDiffFile(props: MultiDiffFileProps) {
  const {
    diff,
    index,
    selected,
    closed,
    onToggle,
    onOpenFollow,
    oid,
    viewportRef,
    active = true,
    loaded = true,
    error,
    onRetry,
  } = props;
  const bodyRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(() => estimatedFileBody(diff));
  const measured = useRef<number | null>(height);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!active || !loaded || closed || !body) return;
    const update = () => {
      const next = body.offsetHeight;
      if (next <= 0 || next === measured.current) return;
      const root = viewportRef.current;
      const before = measured.current;
      if (root && before != null && root.scrollTop > stackedOffsetFromRoot(root, index) + before) {
        root.scrollTop += next - before;
      }
      measured.current = next;
      setHeight((old) => (old === next ? old : next));
      root?.dispatchEvent(new Event(DIFF_STACK_LAYOUT_EVENT));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(body);
    return () => observer.disconnect();
  }, [active, loaded, closed, viewportRef, index]);
  return (
    <section
      data-multi-index={index}
      className="min-w-0 shrink-0 overflow-clip rounded-island border border-border-subtle bg-surface"
    >
      <div className="sticky top-[calc(-1*var(--panel-pad))] z-[1] bg-surface">
        <FileViewHeader
          path={diff.path}
          oid={oid}
          collapse={{ closed, selected, onToggle }}
          onOpenFollow={onOpenFollow}
          metadata={
            <DiffStat
              additions={diff.additions}
              deletions={diff.deletions}
              className="shrink-0 text-xs"
            />
          }
        />
      </div>
      {!closed &&
        (active && loaded ? (
          <div ref={bodyRef}>
            <MultiDiffFileBody {...props} />
          </div>
        ) : (
          <div
            className="h-[var(--multi-body-height)]"
            style={{ '--multi-body-height': `${height}px` } as CSSProperties}
          >
            {active &&
              (error ? <DiffLoadError error={error} onRetry={onRetry} /> : <DiffLoading />)}
          </div>
        ))}
    </section>
  );
}

function MultiDiffFileBody({
  diff,
  view,
  index,
  repoPath,
  oid,
  ignoreWhitespace,
  wholeFile,
  viewportRef,
  onChangeOffsets,
  flashChangeIndex,
}: MultiDiffFileProps) {
  const reportOffsets = useCallback(
    (offsets: number[]) => onChangeOffsets(index, offsets),
    [index, onChangeOffsets],
  );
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
    <div ref={scrollRef} className="isolate">
      <DiffViewer
        diff={paint?.diff ?? diff}
        view={view}
        context={diffViewContext(repoPath, 'multi', {
          path: diff.path,
          oid,
          oldPath: diff.oldPath ?? undefined,
        })}
        embedSides={commitEmbedSides(doc.lines)}
        expand={paint?.expand ?? null}
        scrollRef={scrollRef}
        viewportRef={viewportRef}
        onChangeOffsets={reportOffsets}
        flashChangeIndex={flashChangeIndex}
      />
    </div>
  );
}
