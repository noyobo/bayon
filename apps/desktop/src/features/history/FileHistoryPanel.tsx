import {
  type CommitInfo,
  isOneSidedDiff,
  issueNumbers,
  stripTrailingIssueParens,
} from '@bayon/core';
import {
  Badge,
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  Hint,
  PaneEmpty,
  PaneHeader,
  Spinner,
  Stepper,
} from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import { GitCommitHorizontal, History } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Group, Panel, useDefaultLayout, usePanelRef } from 'react-resizable-panels';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { CommitMenuLabel, CopyCommitHashItem } from '@/components/CommitMenuLabel';
import { IssueChips, IssueText } from '@/components/IssueText';
import { RelativeTime } from '@/components/RelativeTime';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { ipc } from '@/core/ipc';
import { DiffFileMetadata } from '@/features/diff/DiffFileSize';
import { DiffLineCopyItems } from '@/features/diff/DiffLineCopyItems';
import { DiffMinimap, scrollToFraction } from '@/features/diff/DiffMinimap';
import { DiffOptionsToolbar } from '@/features/diff/DiffOptionsToolbar';
import { BackToDiffButton } from '@/features/diff/DiffViewChrome';
import { DiffViewer } from '@/features/diff/DiffViewer';
import { useDiffDocument } from '@/features/diff/document/diffDocument';
import { assembleCommitPaint } from '@/features/diff/document/diffPaint';
import { useDiffSelectAll } from '@/features/diff/interaction/diffCopy';
import { diffLineLocation } from '@/features/diff/interaction/diffLineLocation';
import { useDiffFind } from '@/features/diff/interaction/diffSearch';
import { diffSelectionText } from '@/features/diff/interaction/diffSelection';
import { useDiffView } from '@/features/diff/layout/useDiffView';
import { nextChangeIndex } from '@/features/diff/model/changeJump';
import {
  buildFlatDiff,
  changeBlocksFromRows,
  type ExpandChrome,
} from '@/features/diff/model/flatDiff';
import { commitEmbedSides, wrapUnavailable } from '@/features/diff/render/diffShared';
import type { LineMenuInfo } from '@/features/diff/render/VirtualDiff';
import { FileViewHeader } from '@/features/file-view/FileViewHeader';
import { diffViewContext, fileViewSessionKey } from '@/features/file-view/fileViewContext';
import { useViewScrollPosition } from '@/features/file-view/useViewScrollPosition';
import { createViewSession } from '@/features/file-view/viewSession';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';
import { useShortcuts } from '@/shared/useShortcuts';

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

const historySessions = createViewSession<{ selected: string | null; count: number }>();

export function FileHistoryPanel({ file }: { file: string | null }) {
  const repo = useRepo((s) => s.repo);
  const closeFileHistory = useUi((s) => s.closeFileHistory);
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const [commits, setCommits] = useState<CommitInfo[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const historySeq = useRef(0);
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const listScrollRef = useRef<HTMLDivElement>(null!);
  const historyListPanel = usePanelRef();
  const historyLayout = useDefaultLayout({
    id: 'file-history-reading-v1',
    storage: localStorage,
    panelIds: ['history-list', 'history-diff'],
  });
  const path = repo?.path ?? '';
  const sessionKey = fileViewSessionKey(path, 'history', { path: file ?? '' });
  const loadedSession = useRef('');
  useViewScrollPosition(
    fileViewSessionKey(path, 'history', { path: file ?? '' }, 'list'),
    listScrollRef,
    commits !== null,
  );
  useEffect(() => {
    if (!commits || loadedSession.current !== sessionKey) return;
    historySessions.set(sessionKey, { selected, count: commits.length });
  }, [sessionKey, commits, selected]);
  const viewContext = diffViewContext(path, 'history', {
    path: file ?? '',
    oid: selected ?? undefined,
  });
  const doc = useDiffDocument({
    repoPath: path,
    target: file && selected ? { path: file, oid: selected } : null,
    wholeFile: fullFileDiff,
    ignoreWhitespace,
    enabled: !!file && !!selected,
  });
  const {
    shown,
    expand,
    expandable,
    lineCount,
    lines,
    loading: diffLoading,
    error: diffError,
  } = doc;
  const paintSession = assembleCommitPaint(shown, lineCount, expandable, fullFileDiff, expand);
  const paint = paintSession?.diff ?? null;
  const diffView = useDiffView(scrollRef, paint);
  const paintExpand = paintSession?.expand ?? null;
  const paintChrome: ExpandChrome = paintExpand
    ? { gaps: paintExpand.gaps, eof: paintExpand.eof }
    : null;
  const flatRows =
    paint && !paint.isBinary && !paint.isImage ? buildFlatDiff(paint, diffView, paintChrome) : null;
  const textDiff = paint && !paint.isBinary && !paint.isImage ? paint : null;
  const blocks = flatRows ? changeBlocksFromRows(flatRows) : [];
  const [changeIndex, setChangeIndex] = useState(-1);
  const jumpRef = useRef<(direction: 1 | -1) => void>(() => {});
  jumpRef.current = (direction) => {
    const next = nextChangeIndex(changeIndex, direction, blocks.length);
    const el = scrollRef.current;
    if (next === null || !el) return;
    setChangeIndex(next);
    scrollToFraction(el, blocks[next].fraction);
  };
  useShortcuts([
    { combo: 'p', handler: () => jumpRef.current(-1), skipInInput: true },
    { combo: 'n', handler: () => jumpRef.current(1), skipInInput: true },
  ]);
  const { findBar, search } = useDiffFind(textDiff, scrollRef, flatRows);
  const { selectAllOverlay, selectSide } = useDiffSelectAll(textDiff, scrollRef);
  useEffect(() => {
    if (diffError) toast.error(`Could not load diff: ${diffError}`);
  }, [diffError]);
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
        if (!found) {
          toast.error(`${commit.shortOid} is not in the current graph`);
          return;
        }
        useUi.setState({ previewSurface: 'history' });
      });
  };
  const [lineMenu, setLineMenu] = useState<{
    x: number;
    y: number;
    info: LineMenuInfo;
    selection: string;
    ranges: Range[];
    location: string | null;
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
      .fileHistory(path, file, Math.max(HISTORY_PAGE, historySessions.get(sessionKey)?.count ?? 0))
      .then((page) => {
        if (seq !== historySeq.current) return;
        loadedSession.current = sessionKey;
        setCommits(page.commits);
        setHasMore(page.hasMore);
        const previous = historySessions.get(sessionKey)?.selected;
        setSelected(
          page.commits.some((commit) => commit.oid === previous)
            ? previous!
            : (page.commits[0]?.oid ?? null),
        );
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
    setChangeIndex(-1);
    if (!selected) return;
    scrollRef.current?.scrollTo({ top: 0 });
  }, [selected, file]);

  return (
    <section
      className="flex h-full flex-col bg-transparent"
      aria-label={file ? `History of ${file}` : 'File history'}
    >
      <PaneHeader className="flex-wrap">
        <DiffOptionsToolbar
          context={viewContext}
          wrapUnavailable={!!textDiff && wrapUnavailable(textDiff)}
          wordDiffUnavailable={isOneSidedDiff(textDiff)}
        />
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {blocks.length > 0 && (
            <Stepper
              noun="Change"
              axis="y"
              index={changeIndex}
              count={blocks.length}
              onStep={(direction) => jumpRef.current(direction)}
              prevHint="Previous change (P)"
              nextHint="Next change (N)"
            />
          )}
          <BackToDiffButton onBack={closeFileHistory} />
        </div>
      </PaneHeader>
      {file ? (
        <FileViewHeader
          path={file}
          kind="history"
          oid={selected ?? undefined}
          mode="History"
          revision={selected?.slice(0, 7)}
          description={
            selected
              ? `${commits?.find((commit) => commit.oid === selected)?.parents[0]?.slice(0, 7) ?? 'Empty tree'} → ${selected.slice(0, 7)} · ${commits?.find((commit) => commit.oid === selected)?.summary ?? ''}`
              : undefined
          }
          metadata={<DiffFileMetadata diff={shown} />}
        />
      ) : (
        <PaneHeader>
          <span className="text-muted">Select a file</span>
        </PaneHeader>
      )}

      {!file ? (
        <PaneEmpty
          icon={<History />}
          title="Select a file"
          description="Its commit history will open here."
        />
      ) : (
        <Group
          orientation="horizontal"
          className="min-h-0 flex-1"
          defaultLayout={historyLayout.defaultLayout}
          onLayoutChanged={historyLayout.onLayoutChanged}
        >
          <Panel
            id="history-list"
            panelRef={historyListPanel}
            defaultSize="288px"
            minSize="140px"
            maxSize="60%"
            groupResizeBehavior="preserve-pixel-size"
          >
            <div ref={listScrollRef} className="h-full overflow-y-auto bg-transparent">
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
                <Fragment>
                  <VirtualCommitList
                    commits={commits}
                    scrollRef={listScrollRef}
                    renderRow={(commit) => (
                      <div
                        role="button"
                        tabIndex={0}
                        className={cn(
                          'group flex w-full cursor-pointer items-start gap-2.5 border-b border-border-subtle px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
                          selected === commit.oid
                            ? 'border-l-2 border-l-primary bg-list-selected'
                            : 'border-l-2 border-l-transparent hover:bg-list-hover',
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
                              <IssueText
                                text={stripTrailingIssueParens(commit.summary)}
                                issues={issueNumbers(commit.summary, commit.body)}
                              />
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
                </Fragment>
              )}
            </div>
          </Panel>
          <ResizeSeparator
            className="w-seam"
            aria-label="Resize history list"
            onDoubleClick={() => historyListPanel.current?.resize('288px')}
          />
          <Panel id="history-diff" minSize="160px">
            <div className="relative flex h-full min-h-0 min-w-0 flex-1">
              {findBar}
              {selectAllOverlay}
              <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
                {diffLoading ? (
                  <div className="flex h-full items-center justify-center">
                    <Spinner className="size-5" />
                  </div>
                ) : paint ? (
                  <DiffViewer
                    view={diffView}
                    context={viewContext}
                    diff={paint}
                    embedSides={commitEmbedSides(lines)}
                    scrollRef={scrollRef}
                    search={search}
                    expand={paintExpand}
                    rows={flatRows ?? undefined}
                    onLineContextMenu={(e, info) => {
                      e.preventDefault();
                      setLineMenu({
                        x: e.clientX,
                        y: e.clientY,
                        info,
                        selection:
                          diffSelectionText(scrollRef.current) ??
                          window.getSelection()?.toString() ??
                          '',
                        ranges: captureSelectionRanges(),
                        location: diffLineLocation(e, info, paint),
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
              {paint && !diffLoading && flatRows && (
                <DiffMinimap diff={paint} view={diffView} scrollRef={scrollRef} rows={flatRows} />
              )}
            </div>
          </Panel>
        </Group>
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
          <DiffLineCopyItems
            selection={lineMenu.selection}
            content={lineMenu.info.line.content}
            location={lineMenu.location}
            onSelectAll={() => selectSide(lineMenu.info.side ?? 'new')}
          />
        </ContextMenu>
      )}
    </section>
  );
}
