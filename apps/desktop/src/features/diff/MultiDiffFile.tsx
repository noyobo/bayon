import type { FileDiff } from '@bayon/core';
import { useCallback, useRef } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FileViewHeader } from '@/features/file-view/FileViewHeader';
import { diffViewContext } from '@/features/file-view/fileViewContext';
import { DiffViewer } from './DiffViewer';
import { useDiffDocument } from './document/diffDocument';
import { assembleCommitPaint } from './document/diffPaint';
import { commitEmbedSides } from './render/diffShared';

export function MultiDiffFile({
  diff,
  index,
  selected,
  closed,
  onToggle,
  onOpenFollow,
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
  onOpenFollow: (kind: 'history' | 'blame', rev?: string | null) => void;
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
    enabled: !closed,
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
