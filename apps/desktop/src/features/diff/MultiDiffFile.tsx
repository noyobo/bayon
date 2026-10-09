import type { FileDiff } from '@bayon/core';
import { cn } from '@bayon/design-system';
import { ChevronRight } from 'lucide-react';
import { useCallback, useRef } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FileLabel } from '@/components/FileMenuLabel';
import { diffViewContext } from '@/features/file-view/fileViewContext';
import { DiffViewer } from './DiffViewer';
import { useDiffDocument } from './diffDocument';
import { assembleCommitPaint } from './diffPaint';
import { commitEmbedSides } from './diffShared';

export function MultiDiffFile({
  diff,
  index,
  selected,
  closed,
  onToggle,
  repoPath,
  oid,
  ignoreWhitespace,
  wholeFile,
  viewportRef,
  onChangeOffsets,
  flashChangeIndex,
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
  viewportRef: React.RefObject<HTMLDivElement>;
  onChangeOffsets: (index: number, offsets: number[]) => void;
  flashChangeIndex: number | null;
}) {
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
    <section
      data-multi-index={index}
      className="min-w-0 shrink-0 overflow-clip rounded-shape-sm border border-border-subtle bg-surface"
    >
      <div className="sticky top-[calc(-1*var(--panel-pad))] z-[1] bg-surface">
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
        <div ref={scrollRef} className="isolate">
          <DiffViewer
            diff={paint?.diff ?? diff}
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
      )}
    </section>
  );
}
