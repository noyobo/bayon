import type { CommitFileInfo, FileDiff } from '@bayon/core';
import { filterFiles, sortFilesByPath } from '@bayon/core';
import { PaneEmpty, PaneHeader, SearchInput } from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import { FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FILE_ROW_STRIDE, FileListRow } from '@/components/FileListRow';
import { PathTip } from '@/components/FilePathLabel';
import {
  FileTree,
  type FileTreeFold,
  INITIAL_FOLD,
  nextFold,
  treeIndent,
} from '@/components/FileTree';
import { ChangeSummary } from '@/components/fileStatus';
import { ipc } from '@/core/ipc';
import { DiffLoadError, DiffLoading, PaneCloseButton } from '@/features/diff/DiffViewChrome';
import { DiffIgnoreWhitespaceToggle } from '@/features/diff/DiffViewToggle';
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

  const [diffs, setDiffs] = useState<FileDiff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('');
  const [fold, setFold] = useState<FileTreeFold>(INITIAL_FOLD);

  const path = repo?.path ?? '';

  const fromCommit = commits.find((c) => c.oid === fromOid);
  const toCommit = commits.find((c) => c.oid === toOid);

  useEffect(() => {
    if (!path || !fromOid || !toOid) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void ipc
      .rangeDiff(path, fromOid, toOid, undefined, ignoreWhitespace)
      .then((result) => {
        if (!cancelled) {
          setDiffs(result);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(String((err as { message?: string }).message ?? err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path, fromOid, toOid, ignoreWhitespace, reloadKey]);

  const fileInfo: CommitFileInfo[] = diffs.map((d) => ({
    path: d.path,
    oldPath: d.oldPath ?? null,
    status: d.status as CommitFileInfo['status'],
    additions: d.additions,
    deletions: d.deletions,
    isBinary: d.isBinary,
    isImage: d.isImage,
    sourceOid: undefined,
  }));

  const filtered = sortFilesByPath(filterFiles(fileInfo, diffPath, filter), diffPath);

  const scrollRef = useRef<HTMLDivElement>(null!);

  const renderRow = (diff: CommitFileInfo) => {
    return (
      <PathTip key={diff.path} path={diff.path} kind={diff.status} side="left">
        <FileListRow
          as="button"
          path={diff.path}
          kind={diff.status}
          className="border-b border-border-subtle text-left hover:bg-surface-raised"
          onClick={() => {
            openCenterDiff({
              path: diff.path,
              fromOid,
              toOid,
              oldPath: diff.oldPath,
            });
          }}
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

  const renderTreeRow = (diff: CommitFileInfo, depth: number) => {
    return (
      <PathTip key={diff.path} path={diff.path} kind={diff.status} side="left">
        <FileListRow
          as="button"
          path={diff.path}
          kind={diff.status}
          showDir={false}
          className="w-full border-b border-border-subtle text-left hover:bg-surface-raised"
          style={{ paddingLeft: treeIndent(depth) }}
          onClick={() => {
            openCenterDiff({
              path: diff.path,
              fromOid,
              toOid,
              oldPath: diff.oldPath,
            });
          }}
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
        <DiffIgnoreWhitespaceToggle />
        <PaneCloseButton onClose={closeRangeDiff} />
      </PaneHeader>

      {loading ? (
        <DiffLoading />
      ) : error ? (
        <DiffLoadError error={error} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : (
        <>
          <PaneHeader>
            <span className="text-xs font-medium">FILES {filtered.length}</span>
            <div className="flex-1" />
            <ChangeSummary files={fileInfo} />
          </PaneHeader>

          {fileInfo.length > 0 && (
            <PaneHeader>
              <SearchInput value={filter} onChange={setFilter} onClose={() => setFilter('')} />
            </PaneHeader>
          )}

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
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
                fold={fold}
                pathOf={(item) => item.path}
                onFoldState={(state) => {
                  if (!state.hasFolders) return;
                  setFold(nextFold(fold, state.allCollapsed ? 'expand' : 'collapse'));
                }}
                renderFile={renderTreeRow}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
