import type { CommitFileInfo, FileDiff } from '@bayon/core';
import { filterFiles, sortFilesByPath } from '@bayon/core';
import { Button, cn, Hint, PaneEmpty, PaneHeader, SearchInput } from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowRightLeft, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FILE_ROW_STRIDE, FileListRow } from '@/components/FileListRow';
import { PathTip } from '@/components/FilePathLabel';
import {
  FileTree,
  type FileTreeFold,
  FileTreeFoldButton,
  type FileTreeFoldState,
  INITIAL_FOLD,
  nextFold,
} from '@/components/FileTree';
import { ChangeSummary } from '@/components/fileStatus';
import { ipc } from '@/core/ipc';
import { DiffViewOptions } from '@/features/diff/DiffOptionsToolbar';
import { DiffLoadError, DiffLoading, PaneCloseButton } from '@/features/diff/DiffViewChrome';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

const diffPath = (diff: CommitFileInfo) => diff.path;

const VIRTUAL_FILE_THRESHOLD = 200;

function VirtualFileRows({
  diffs,
  scrollRef,
  renderRow,
}: {
  diffs: CommitFileInfo[];
  scrollRef: React.RefObject<HTMLDivElement>;
  renderRow: (diff: CommitFileInfo) => React.ReactNode;
}) {
  const listRef = useRef<HTMLDivElement>(null!);
  const virtualizer = useVirtualizer({
    count: diffs.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => FILE_ROW_STRIDE,
    scrollMargin: 0,
    overscan: 10,
  });

  return (
    <div ref={listRef} style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: `${item.size}px`,
            transform: `translateY(${Math.round(item.start)}px)`,
          }}
        >
          {renderRow(diffs[item.index])}
        </div>
      ))}
    </div>
  );
}

interface RangeDiffPanelProps {
  fromOid: string;
  toOid: string;
  fromLabel?: string;
  toLabel?: string;
}

export function RangeDiffPanel({ fromOid, toOid, fromLabel, toLabel }: RangeDiffPanelProps) {
  const repo = useRepo((s) => s.repo);
  const commits = useGraph((s) => s.commits);
  const fileTree = useUi((s) => s.fileTree);
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const closeRangeDiff = useUi((s) => s.closeRangeDiff);
  const swapRangeDiff = useUi((s) => s.swapRangeDiff);
  const activeFile = useUi((s) => {
    const target = s.fileView?.target;
    return target?.fromOid === fromOid && target.toOid === toOid ? target.path : null;
  });

  const [result, setResult] = useState<
    | { key: string; diffs: FileDiff[]; error?: never }
    | { key: string; error: string; diffs?: never }
    | null
  >(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('');
  const [foldState, setFoldState] = useState<FileTreeFoldState | null>(null);
  const [fold, setFold] = useState<FileTreeFold>(INITIAL_FOLD);

  const path = repo?.path ?? '';
  const requestKey = JSON.stringify([path, fromOid, toOid, ignoreWhitespace, reloadKey]);
  const current = result?.key === requestKey ? result : null;

  const fromCommit = commits.find((c) => c.oid === fromOid);
  const toCommit = commits.find((c) => c.oid === toOid);

  useEffect(() => {
    if (!path || !fromOid || !toOid) return;
    let cancelled = false;
    void ipc
      .rangeDiff(path, fromOid, toOid, undefined, ignoreWhitespace)
      .then((diffs) => {
        if (!cancelled) setResult({ key: requestKey, diffs });
      })
      .catch((err) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            error: String((err as { message?: string }).message ?? err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path, fromOid, toOid, ignoreWhitespace, requestKey]);

  const fileInfo: CommitFileInfo[] = (current?.diffs ?? []).map((d) => ({
    path: d.path,
    oldPath: d.oldPath ?? null,
    status: d.status as CommitFileInfo['status'],
    additions: d.additions,
    deletions: d.deletions,
    isBinary: d.isBinary,
    isImage: d.isImage,
    sourceOid: undefined,
  }));

  const filtered = sortFilesByPath(
    filterFiles(fileInfo, (diff) => `${diff.path} ${diff.oldPath ?? ''}`, filter),
    diffPath,
  );

  const scrollRef = useRef<HTMLDivElement>(null!);

  const renderRow = (diff: CommitFileInfo, depth?: number) => {
    const active = activeFile === diff.path;
    return (
      <PathTip key={diff.path} path={diff.path} kind={diff.status} side="left">
        <FileListRow
          as="button"
          tabIndex={0}
          aria-current={active || undefined}
          data-selected-file-row={active || undefined}
          path={diff.path}
          kind={diff.status}
          className={cn(
            'border-b border-border-subtle text-left focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus-ring',
            active ? 'bg-list-selected' : 'hover:bg-list-hover',
          )}
          treeDepth={depth}
          onClick={() => openCenterDiff({ path: diff.path, fromOid, toOid, oldPath: diff.oldPath })}
          trailing={
            !diff.oldPath ? (
              <DiffStat
                additions={diff.additions}
                deletions={diff.deletions}
                className="shrink-0 text-faint"
              />
            ) : null
          }
        />
      </PathTip>
    );
  };

  return (
    <div className="flex h-full flex-col bg-transparent">
      <PaneHeader>
        <span className="flex-1 select-none truncate text-sm font-medium">
          {fromLabel ?? fromCommit?.shortOid ?? fromOid.slice(0, 8)}
          {' → '}
          {toLabel ?? toCommit?.shortOid ?? toOid.slice(0, 8)}
        </span>
        <Hint label="Swap comparison direction">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Swap comparison direction"
            disabled={fromOid === toOid}
            onClick={swapRangeDiff}
          >
            <ArrowRightLeft className="size-4" />
          </Button>
        </Hint>
        <DiffViewOptions wrapUnavailable={false} />
        <PaneCloseButton onClose={closeRangeDiff} />
      </PaneHeader>

      {!current ? (
        <DiffLoading />
      ) : current.error !== undefined ? (
        <DiffLoadError error={current.error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <>
          <PaneHeader>
            <span className="text-xs font-medium">FILES {filtered.length}</span>
            <div className="flex-1" />
            <ChangeSummary files={fileInfo} />
            {fileTree && (
              <FileTreeFoldButton
                state={foldState}
                onFold={(mode) => setFold((prev) => nextFold(prev, mode))}
              />
            )}
          </PaneHeader>

          {fileInfo.length > 0 && (
            <PaneHeader>
              <SearchInput value={filter} onChange={setFilter} onClose={() => setFilter('')} />
            </PaneHeader>
          )}

          <div
            ref={scrollRef}
            data-tree-viewport={fileTree || undefined}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {filtered.length === 0 && filter && (
              <p className="py-6 text-center text-xs text-faint">No files match</p>
            )}
            {filtered.length === 0 && !filter && (
              <PaneEmpty
                icon={<FileText />}
                title="No changes"
                description="These two revisions have the same tree."
              />
            )}
            {filtered.length > 0 && !fileTree && filtered.length > VIRTUAL_FILE_THRESHOLD && (
              <VirtualFileRows diffs={filtered} scrollRef={scrollRef} renderRow={renderRow} />
            )}
            {filtered.length > 0 && !fileTree && filtered.length <= VIRTUAL_FILE_THRESHOLD && (
              <div>
                {filtered.map((diff) => (
                  <div key={diff.path}>{renderRow(diff)}</div>
                ))}
              </div>
            )}
            {filtered.length > 0 && fileTree && (
              <FileTree
                items={filtered}
                activeFileKey={activeFile}
                fold={fold}
                pathOf={(item) => item.path}
                onFoldState={setFoldState}
                renderFile={renderRow}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
