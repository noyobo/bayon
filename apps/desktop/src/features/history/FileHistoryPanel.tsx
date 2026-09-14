import { type CommitInfo, type FileDiff, stripTrailingIssueParens } from '@angkorgit/core';
import {
  Badge,
  Button,
  cn,
  ContextMenu,
  DropdownMenuItem,
  Hint,
  Kbd,
  PaneEmpty,
  Spinner,
} from '@angkorgit/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Columns2,
  Copy,
  FileText,
  GitCommitHorizontal,
  History,
  Rows3,
  TextSelect,
  WholeWord,
  WrapText,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { IssueChips, IssueText } from '@/components/IssueText';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import { FileTypeIcon } from '@/components/FileTypeIcon';
import { RelativeTime } from '@/components/RelativeTime';
import { ipc } from '@/core/ipc';
import { useDiffSelectAll } from '@/features/diff/diffCopy';
import { wrapUnavailable } from '@/features/diff/diffShared';
import { useDiffFind } from '@/features/diff/diffSearch';
import { DiffFileSize } from '@/features/diff/DiffFileSize';
import { DiffMinimap } from '@/features/diff/DiffMinimap';
import { DiffViewer } from '@/features/diff/DiffViewer';
import { useExpandedDiff } from '@/features/diff/textDiffExpansion';
import type { LineMenuInfo } from '@/features/diff/VirtualDiff';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';

const HISTORY_PAGE = 500;
const COMMIT_ROW_ESTIMATE = 54;

function VirtualCommitList({
  commits,
  scrollRef,
  renderRow,
}: {
  commits: CommitInfo[];
  scrollRef: React.RefObject<HTMLDivElement>;
  renderRow: (commit: CommitInfo) => React.ReactNode;
}) {
  const virtualizer = useVirtualizer({
    count: commits.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => COMMIT_ROW_ESTIMATE,
    getItemKey: (index) => commits[index].oid,
    overscan: 12,
  });
  return (
    <ul className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => (
        <li
          key={item.key}
          ref={virtualizer.measureElement}
          data-index={item.index}
          role="row"
          className="absolute left-0 top-0 w-full"
          style={{ transform: `translateY(${item.start}px)` }}
        >
          {renderRow(commits[item.index])}
        </li>
      ))}
    </ul>
  );
}

export function FileHistoryPanel({ file }: { file: string | null }) {
  const repo = useRepo((s) => s.repo);
  const closeFileHistory = useUi((s) => s.closeFileHistory);
  const diffView = useUi((s) => s.diffView);
  const setDiffView = useUi((s) => s.setDiffView);
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const [commits, setCommits] = useState<CommitInfo[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const historySeq = useRef(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [diff, setDiff] = useState<FileDiff | null>(null);
  const [fileText, setFileText] = useState<string | null>(null);
  const [diffLoading, setDiffLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const listScrollRef = useRef<HTMLDivElement>(null!);
  const path = repo?.path ?? '';
  const { shown, expand, expandable, lineCount } = useExpandedDiff(diff, fileText, fullFileDiff);
  const textDiff = shown && !shown.isBinary && !shown.isImage ? shown : null;
  const { findBar, search } = useDiffFind(
    textDiff,
    scrollRef,
    expandable && !fullFileDiff ? lineCount : null,
  );
  const { selectAllOverlay, selectSide } = useDiffSelectAll(textDiff, scrollRef);
  const [commitMenu, setCommitMenu] = useState<{ x: number; y: number; commit: CommitInfo } | null>(
    null,
  );
  const openCommit = (commit: CommitInfo) => {
    const path = repo?.path;
    if (!path) return;
    closeFileHistory();
    void useGraph
      .getState()
      .revealCommit(path, commit.oid)
      .then((found) => {
        if (!found) toast.error(`${commit.shortOid} is not in the current graph`);
      });
  };
  const [lineMenu, setLineMenu] = useState<{
    x: number;
    y: number;
    info: LineMenuInfo;
    selection: string;
    ranges: Range[];
  } | null>(null);
  useKeepSelection(lineMenu?.ranges ?? null);

  useEffect(() => {
    if (!path || !file) {
      setCommits(null);
      setHistoryError(null);
      setSelected(null);
      setHasMore(false);
      setLoadingMore(false);
      return;
    }
    const seq = ++historySeq.current;
    setCommits(null);
    setHistoryError(null);
    setSelected(null);
    setHasMore(false);
    setLoadingMore(false);
    void ipc
      .fileHistory(path, file, HISTORY_PAGE)
      .then((page) => {
        if (seq !== historySeq.current) return;
        setCommits(page.commits);
        setHasMore(page.hasMore);
        setSelected(page.commits[0]?.oid ?? null);
      })
      .catch((error) => {
        if (seq !== historySeq.current) return;
        setHistoryError((error as { message?: string }).message ?? String(error));
      });
    return () => {
      historySeq.current++;
    };
  }, [path, file, historyAttempt]);

  const loadOlder = () => {
    if (!path || !file || !commits || loadingMore) return;
    const seq = historySeq.current;
    setLoadingMore(true);
    void ipc
      .fileHistory(path, file, HISTORY_PAGE, commits.length)
      .then((page) => {
        if (seq !== historySeq.current) return;
        setCommits([...commits, ...page.commits]);
        setHasMore(page.hasMore);
      })
      .catch((error) => {
        if (seq !== historySeq.current) return;
        toast.error(`File history failed: ${(error as { message?: string }).message ?? error}`);
      })
      .finally(() => {
        if (seq === historySeq.current) setLoadingMore(false);
      });
  };

  useEffect(() => {
    if (!path || !file || !selected) {
      setDiff(null);
      return;
    }
    let cancelled = false;
    setDiffLoading(true);
    void ipc
      .commitFileDiff(path, selected, file)
      .then((next) => {
        if (cancelled) return;
        setDiff(next);
        scrollRef.current?.scrollTo({ top: 0 });
      })
      .catch((error) => {
        if (cancelled) return;
        toast.error(`Could not load diff: ${(error as { message?: string }).message ?? error}`);
        setDiff(null);
      })
      .finally(() => {
        if (!cancelled) setDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path, selected, file]);

  useEffect(() => {
    if (!path || !file || !selected) {
      setFileText(null);
      return;
    }
    let cancelled = false;
    setFileText(null);
    void ipc
      .diffFileText(path, file, selected, false)
      .then((text) => {
        if (!cancelled) setFileText(text);
      })
      .catch(() => {
        if (!cancelled) setFileText(null);
      });
    return () => {
      cancelled = true;
    };
  }, [path, selected, file]);

  return (
    <section
      className="flex h-full flex-col bg-background"
      aria-label={file ? `History of ${file}` : 'File history'}
    >
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3">
        <Hint label="Inline diff">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Inline diff"
            className={cn(diffView === 'inline' && 'bg-surface-raised text-foreground')}
            onClick={() => setDiffView('inline')}
          >
            <Rows3 className="size-3.5" />
          </Button>
        </Hint>
        <Hint label="Side-by-side diff">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Side-by-side diff"
            className={cn(diffView === 'split' && 'bg-surface-raised text-foreground')}
            onClick={() => setDiffView('split')}
          >
            <Columns2 className="size-3.5" />
          </Button>
        </Hint>
        <Hint label={wordDiff ? 'Word diff on' : 'Word diff off'}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Toggle word diff"
            className={cn(wordDiff && 'bg-surface-raised text-primary')}
            onClick={() => setWordDiff(!wordDiff)}
          >
            <WholeWord className="size-3.5" />
          </Button>
        </Hint>
        <Hint
          label={
            textDiff && wrapUnavailable(textDiff)
              ? 'Wrapping is off for large files to keep scrolling smooth'
              : wrapLines
                ? 'Lines wrapped — click for horizontal scroll'
                : 'Wrap long lines'
          }
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Toggle line wrapping"
            disabled={!!textDiff && wrapUnavailable(textDiff)}
            className={cn(wrapLines && 'bg-surface-raised text-primary')}
            onClick={() => setWrapLines(!wrapLines)}
          >
            <WrapText className="size-3.5" />
          </Button>
        </Hint>
        <Hint
          label={
            !expandable
              ? 'Whole file is unavailable for this diff'
              : fullFileDiff
                ? 'Whole file shown — click for changes only'
                : 'Show whole file'
          }
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Toggle whole file view"
            disabled={!expandable}
            className={cn(fullFileDiff && 'bg-surface-raised text-primary')}
            onClick={() => setFullFileDiff(!fullFileDiff)}
          >
            <FileText className="size-3.5" />
          </Button>
        </Hint>
      </div>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3">
        {file && <FileTypeIcon path={file} className="size-3.5" />}
        <span className="min-w-0 flex-1 select-none truncate font-mono text-xs">
          {file ?? 'Select a file'}
        </span>
        {diff && <DiffFileSize oldBytes={diff.oldBytes} newBytes={diff.newBytes} />}
        {diff && !diff.isBinary && !diff.isImage && (
          <span className="shrink-0 tabular-nums text-xs">
            <span className="text-danger">−{diff.deletions}</span>{' '}
            <span className="text-success">+{diff.additions}</span>
          </span>
        )}
        <Hint
          label={
            <span className="flex items-center gap-1">
              Back to diff <Kbd>Esc</Kbd>
            </span>
          }
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close file history"
            onClick={closeFileHistory}
          >
            <X className="size-4" />
          </Button>
        </Hint>
      </div>

      {!file ? (
        <PaneEmpty
          icon={<History />}
          title="Select a file"
          description="Its commit history will open here."
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <div
            ref={listScrollRef}
            className="w-72 shrink-0 overflow-y-auto border-r border-border-subtle bg-surface"
          >
            {historyError ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
                <p className="text-sm text-danger">Could not load file history: {historyError}</p>
                <Button variant="ghost" size="sm" onClick={() => setHistoryAttempt((n) => n + 1)}>
                  Retry
                </Button>
              </div>
            ) : commits === null ? (
              <div className="flex h-full items-center justify-center">
                <Spinner className="size-5" />
              </div>
            ) : commits.length === 0 ? (
              <PaneEmpty
                icon={<GitCommitHorizontal />}
                title="No history"
                description="No commits touch this file on the current branch."
              />
            ) : (
              <>
                <VirtualCommitList
                  commits={commits}
                  scrollRef={listScrollRef}
                  renderRow={(commit) => (
                    <div
                      role="button"
                      tabIndex={0}
                      className={cn(
                        'group flex w-full cursor-pointer items-start gap-2.5 border-b border-border-subtle px-3 py-2.5 text-left',
                        selected === commit.oid
                          ? 'border-l-2 border-l-primary bg-surface-raised'
                          : 'border-l-2 border-l-transparent hover:bg-surface-raised/60',
                      )}
                      onClick={() => setSelected(commit.oid)}
                      onDoubleClick={() => openCommit(commit)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelected(commit.oid);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setCommitMenu({ x: e.clientX, y: e.clientY, commit });
                      }}
                    >
                      <Avatar name={commit.author.name} email={commit.author.email} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="min-w-0 flex-1 truncate text-xs text-foreground"
                            title={commit.summary || undefined}
                          >
                            <IssueText text={stripTrailingIssueParens(commit.summary)} />
                          </span>
                          <IssueChips summary={commit.summary} body={commit.body} />
                        </span>
                        <span className="block truncate text-[11px] text-muted">
                          {commit.author.name} · <RelativeTime time={commit.author.time} />
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <Badge tone="neutral" className="font-mono text-[10px]">
                          {commit.shortOid}
                        </Badge>
                        <Hint label="Open this commit in the graph with all its files">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="h-5 w-5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                            aria-label={`Open commit ${commit.shortOid}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openCommit(commit);
                            }}
                          >
                            <GitCommitHorizontal className="size-3.5" />
                          </Button>
                        </Hint>
                      </span>
                    </div>
                  )}
                />
                {hasMore && (
                  <div className="py-2 text-center">
                    <Button variant="ghost" size="sm" disabled={loadingMore} onClick={loadOlder}>
                      {loadingMore ? <Spinner className="size-3.5" /> : 'Show older changes'}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="relative flex min-h-0 min-w-0 flex-1">
            {findBar}
            {selectAllOverlay}
            <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
              {diffLoading ? (
                <div className="flex h-full items-center justify-center">
                  <Spinner className="size-5" />
                </div>
              ) : shown ? (
                <DiffViewer
                  diff={shown}
                  scrollRef={scrollRef}
                  search={search}
                  onExpand={expandable && !fullFileDiff ? expand : undefined}
                  newLineCount={expandable && !fullFileDiff ? lineCount : null}
                  onLineContextMenu={(e, info) => {
                    e.preventDefault();
                    setLineMenu({
                      x: e.clientX,
                      y: e.clientY,
                      info,
                      selection: window.getSelection()?.toString() ?? '',
                      ranges: captureSelectionRanges(),
                    });
                  }}
                />
              ) : (
                <PaneEmpty
                  icon={<GitCommitHorizontal />}
                  title={selected ? 'No changes' : 'Select a commit'}
                  description={
                    selected
                      ? 'This file may have been renamed in that commit.'
                      : 'See how this file changed.'
                  }
                />
              )}
            </div>
            {shown && !diffLoading && (
              <DiffMinimap diff={shown} view={diffView} scrollRef={scrollRef} />
            )}
          </div>
        </div>
      )}

      {commitMenu && (
        <ContextMenu x={commitMenu.x} y={commitMenu.y} onClose={() => setCommitMenu(null)}>
          <CommitMenuLabel
            shortOid={commitMenu.commit.shortOid}
            summary={commitMenu.commit.summary}
          />
          <DropdownMenuItem onClick={() => openCommit(commitMenu.commit)}>
            <GitCommitHorizontal /> Open commit with all its files
          </DropdownMenuItem>
          <CopyCommitHashItem oid={commitMenu.commit.oid} />
        </ContextMenu>
      )}

      {lineMenu && (
        <ContextMenu
          x={lineMenu.x}
          y={lineMenu.y}
          onClose={() => setLineMenu(null)}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          {lineMenu.selection && (
            <DropdownMenuItem
              onClick={() => {
                void navigator.clipboard.writeText(lineMenu.selection);
                toast.success('Copied');
              }}
            >
              <Copy /> Copy
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => {
              void navigator.clipboard.writeText(lineMenu.info.line.content);
              toast.success('Line copied');
            }}
          >
            <Copy /> Copy line
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => selectSide(lineMenu.info.side ?? 'new')}>
            <TextSelect /> Select all
          </DropdownMenuItem>
        </ContextMenu>
      )}
    </section>
  );
}
