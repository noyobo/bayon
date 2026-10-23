import type { CommitFileInfo, CommitInfo, FileChangeStatus, FileDiff } from '@bayon/core';
import {
  aiCapabilities,
  filesInOpenGroups,
  filterFiles,
  groupFilesByStatus,
  issueNumbers,
  joinCommitMessage,
  listFilesByPath,
  sortCommitTags,
  splitNpmPackageTag,
} from '@bayon/core';
import {
  Badge,
  Button,
  Checkbox,
  ContextMenu,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  dismissHints,
  Hint,
  Logo,
  PaneEmpty,
  PaneHeader,
  SearchInput,
  ToggleButton,
} from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArchiveRestore,
  Boxes,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  FileOutput,
  FileText,
  MessageCircleDashedCheck,
  Monitor,
  Sparkles,
  Tag as TagIcon,
} from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Group, Panel, useDefaultLayout } from 'react-resizable-panels';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { CommitBody } from '@/components/CommitBody';
import { FILE_ROW_STRIDE, FileListRow } from '@/components/FileListRow';
import { FileMenuLabel } from '@/components/FileMenuLabel';
import { PathTip } from '@/components/FilePathLabel';
import { FileStatusGroups } from '@/components/FileStatusGroups';
import {
  collectFolderItems,
  FileTree,
  type FileTreeFold,
  FileTreeFoldButton,
  type FileTreeFoldState,
  type FileTreeHandle,
  fileHighlighted,
  INITIAL_FOLD,
  nextFold,
  treeIndent,
} from '@/components/FileTree';
import { ChangeSummary } from '@/components/fileStatus';
import { IssueText } from '@/components/IssueText';
import { RelativeTime } from '@/components/RelativeTime';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { ScrollView } from '@/components/ScrollView';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import { AiResultDialog } from '@/features/ai/AiResultDialog';
import { getAiProvider, useAiReady } from '@/features/ai/client';
import { explainKeyFor, useAiWork } from '@/features/ai/store';
import { openRewordCommitBox } from '@/features/commit/openCommitBox';
import {
  clearFileStepOrder,
  commitStepScope,
  publishFileStepOrder,
} from '@/features/diff/interaction/fileStepOrder';
import { FileActionsMenu } from '@/features/file-actions/FileActionsMenu';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { takeColumnArrow } from '@/features/ui/columnArrows';
import {
  type FileViewFollowMode,
  fileViewFollowMode,
  useFileViewFollow,
} from '@/features/ui/fileViewFollow';
import { firstFileOpenDecision } from '@/features/ui/firstFileOpen';
import { consumeFocusRequest, useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { basename } from '@/shared/utils';
import { InspectorFileListTools } from './InspectorFileListTools';
import { InspectorTitle } from './InspectorShell';
import { unstageFileFromCommit, unstageFromCommitGate } from './unstageFromCommit';
import { useFocusOutline, useInspectorFileList } from './useInspectorFileList';

const diffPath = (diff: CommitFileInfo) => diff.path;

const VIRTUAL_FILE_THRESHOLD = 200;

function diffToText(diffs: FileDiff[]): string {
  return diffs
    .map(
      (d) =>
        `--- ${d.oldPath ?? d.path}\n+++ ${d.path}\n` +
        d.hunks
          .map(
            (h) =>
              `${h.header}\n${h.lines.map((l) => `${l.kind === 'addition' ? '+' : l.kind === 'deletion' ? '-' : ' '}${l.content}`).join('\n')}`,
          )
          .join('\n'),
    )
    .join('\n\n');
}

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
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) {
      const top = Math.round(el.offsetTop);
      setScrollMargin((prev) => (prev === top ? prev : top));
    }
  });
  const virtualizer = useVirtualizer({
    count: diffs.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => FILE_ROW_STRIDE,
    getItemKey: (index) => diffs[index].path,
    overscan: 12,
    scrollMargin,
    scrollPaddingStart: 36,
  });
  return (
    <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          className="absolute left-0 w-full"
          style={{
            top: 0,
            height: item.size,
            transform: `translateY(${Math.round(item.start - scrollMargin)}px)`,
          }}
        >
          {renderRow(diffs[item.index])}
        </div>
      ))}
    </div>
  );
}

export function CommitDetails({
  commit,
  diffs,
  loading,
  error,
  onRetry,
  title,
  back,
}: {
  commit: CommitInfo;
  diffs: CommitFileInfo[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Pane identity for the merged bar: "Commit" or "Stash". */
  title: string;
  /** Back-to-working-copy control, owned by CommitPane, closed here in the bar. */
  back: ReactNode;
}) {
  const select = useGraph((s) => s.select);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const fileView = useUi((s) => s.fileView);
  const fileTree = useUi((s) => s.fileTree);
  const fileGroup = useUi((s) => s.fileGroup);
  const setFileGroup = useUi((s) => s.setFileGroup);
  const repo = useRepo((s) => s.repo);
  const repoPath = repo?.path ?? '';
  const remotes = useRepo((s) => s.remotes);
  const tags = sortCommitTags(commit.refs);
  const commitIssues = issueNumbers(commit.summary, commit.body);
  const nonTagRefs = commit.refs.filter((ref) => ref.kind !== 'tag');
  const stash = useRepo((s) => s.stashes.find((entry) => entry.oid === commit.oid) ?? null);
  const unpushedOids = useRepo((s) => s.unpushedOids);
  const canReword = !stash && unpushedOids.includes(commit.oid);
  const openReword = () => {
    if (!canReword) return;
    openRewordCommitBox(commit.oid, joinCommitMessage(commit.summary, commit.body));
  };
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const externalEditor = useSettings((s) => s.externalEditor);
  const explainKey = explainKeyFor(repoPath, commit.oid);
  const aiText = useAiWork((s) => s.explains[explainKey] ?? null);
  const aiBusy = useAiWork((s) => !!s.explainBusy[explainKey]);
  const [aiExpanded, setAiExpanded] = useState(false);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const aiReady = useAiReady();
  const [fold, setFold] = useState<FileTreeFold>(INITIAL_FOLD);
  const [foldState, setFoldState] = useState<FileTreeFoldState | null>(null);
  const [fileQuery, setFileQuery] = useState('');
  const fileFilterOpen = useUi((s) => s.fileFilterOpen);
  const fileFilterFocusSeq = useUi((s) => s.fileFilterFocusSeq);
  useEffect(() => {
    if (!fileFilterOpen) setFileQuery('');
  }, [fileFilterOpen]);
  const filtering = fileQuery.trim().length > 0;
  const shownDiffs = filterFiles(diffs, diffPath, fileQuery);
  const grouped = fileGroup && !fileTree;
  const listedDiffs = listFilesByPath(shownDiffs, diffPath, (d) => d.status, grouped);
  useEffect(() => {
    if (loading || error) return;
    const frame = requestAnimationFrame(() => {
      void logger.perf('commit.files-frame', {
        path: repoPath,
        oid: commit.oid,
        files: listedDiffs.length,
        at_ms: Math.round(performance.now()),
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [commit.oid, repoPath, loading, error, listedDiffs.length]);
  const fileGroups = grouped ? groupFilesByStatus(listedDiffs, (d) => d.status) : null;
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const pickAnchor = useRef<string | null>(null);
  useEffect(() => {
    setFileQuery('');
    setPicked(new Set());
    setTagsExpanded(false);
    pickAnchor.current = null;
  }, [commit.oid]);
  useEffect(() => {
    if (picked.size === 0) return;
    const present = new Set(diffs.map((d) => d.path));
    if ([...picked].every((p) => present.has(p))) return;
    setPicked(new Set([...picked].filter((p) => present.has(p))));
  }, [diffs, picked]);

  const togglePick = (file: string, range: boolean) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (range && pickAnchor.current) {
        const order = listedDiffs.map((d) => d.path);
        const from = order.indexOf(pickAnchor.current);
        const to = order.indexOf(file);
        if (from >= 0 && to >= 0) {
          const [a, b] = from < to ? [from, to] : [to, from];
          for (const p of order.slice(a, b + 1)) next.add(p);
          return next;
        }
      }
      if (next.has(file)) next.delete(file);
      else next.add(file);
      pickAnchor.current = file;
      return next;
    });
  };
  const filesRef = useRef<HTMLDivElement>(null!);
  const followFileView = useFileViewFollow();
  const [cursor, setCursor] = useState<{ path: string; oid: string } | null>(null);
  const treeNavRef = useRef<FileTreeHandle>(null);
  useEffect(() => {
    const path = fileView?.target.path;
    const oid = fileView?.target.oid;
    if (!path) {
      setCursor(null);
      return;
    }
    setCursor((c) => (c?.path === path && c.oid === oid ? c : { path, oid: oid ?? '' }));
  }, [fileView?.target.path, fileView?.target.oid]);
  const cursorPath = cursor?.path ?? fileView?.target.path;
  const cursorOid = cursor?.oid ?? fileView?.target.oid;
  const activeIndex = listedDiffs.findIndex(
    (d) => cursorPath === d.path && cursorOid === (d.sourceOid ?? commit.oid),
  );
  const diffKey = (diff: CommitFileInfo) => `${diff.path}\0${diff.sourceOid ?? commit.oid}`;
  const visibleKeysRef = useRef<string[]>([]);
  const openDiffRef = useRef<(key: string, mode: FileViewFollowMode) => void>(() => {});
  const foldRef = useRef<(status: FileChangeStatus) => void>(() => {});
  const list = useInspectorFileList({
    tree: fileTree,
    grouped,
    groups: fileGroups,
    fileKey: diffKey,
    currentKey: cursorPath ? `${cursorPath}\0${cursorOid || commit.oid}` : null,
    readVisibleKeys: () => visibleKeysRef.current,
    tryTreeKey: (event) => treeNavRef.current?.onKeyDown(event) ?? false,
    onLand: (key, mode) => openDiffRef.current(key, mode),
    onPrimary: (status, toggleOnly) => {
      if (!toggleOnly) foldRef.current(status);
    },
  });
  const { folderCursor, groupCursor, collapsed, toggleGroup } = list;
  useFocusOutline(filesRef, { group: groupCursor, folder: folderCursor });
  foldRef.current = toggleGroup;
  visibleKeysRef.current = (
    grouped ? filesInOpenGroups(listedDiffs, (d) => d.status, collapsed) : listedDiffs
  ).map(diffKey);
  const stepScope = commitStepScope(commit.oid);
  useLayoutEffect(() => {
    if (fileTree) {
      const items = treeNavRef.current?.visibleItems() as CommitFileInfo[] | undefined;
      if (items) {
        publishFileStepOrder(
          stepScope,
          items.map((diff) => diff.path),
        );
        return;
      }
    }
    const rows = grouped ? filesInOpenGroups(listedDiffs, (d) => d.status, collapsed) : listedDiffs;
    publishFileStepOrder(
      stepScope,
      rows.map((diff) => diff.path),
    );
  });
  useLayoutEffect(() => () => clearFileStepOrder(stepScope), [stepScope]);
  openDiffRef.current = (key, mode) => {
    const diff = listedDiffs.find((item) => diffKey(item) === key);
    if (!diff) return;
    const oid = diff.sourceOid ?? commit.oid;
    setCursor({ path: diff.path, oid });
    const selectionEpoch = useGraph.getState().selectionEpoch();
    followFileView(() => {
      if (useGraph.getState().selectionEpoch() !== selectionEpoch) return;
      openCenterDiff({ path: diff.path, oid, oldPath: diff.oldPath });
    }, mode);
    requestAnimationFrame(() => {
      filesRef.current?.querySelector('[data-active-file]')?.scrollIntoView({ block: 'nearest' });
    });
  };
  const openFileAt = (index: number, mode: FileViewFollowMode = 'now') => {
    const d = listedDiffs[index];
    if (!d) return;
    list.land(diffKey(d), mode);
  };
  const inspectorFocusSeq = useUi((s) => s.inspectorFocusSeq);
  const wantFirstFile = useRef(true);
  useEffect(() => {
    if (!consumeFocusRequest('inspector', inspectorFocusSeq)) return;
    filesRef.current?.focus();
    if (activeIndex >= 0) return;
    if (!loading && listedDiffs.length > 0) openFileAt(0);
    else wantFirstFile.current = true;
  }, [inspectorFocusSeq, activeIndex, loading, listedDiffs, openFileAt]);
  useEffect(() => {
    const decision = firstFileOpenDecision({
      armed: wantFirstFile.current,
      listingCount: loading ? null : listedDiffs.length,
      subjectOwns: true,
      dockEmpty: !useUi.getState().fileView,
      repoSettled: !useRepo.getState().provisional,
    });
    if (decision === 'wait') return;
    wantFirstFile.current = false;
    if (decision === 'open') openFileAt(0);
  }, [loading, listedDiffs, openFileAt]);
  // The file list is a selection, not a menu. A commit with files always has a
  // row active here, even when the dock was already showing some other file.
  useEffect(() => {
    if (loading || error) return;
    if (diffs.length === 0) {
      useUi.getState().closeCenterDiff();
      return;
    }
    if (listedDiffs.length === 0 || activeIndex >= 0) return;
    const prefer = useUi.getState().fileView?.target.path;
    const index = listedDiffs.findIndex((diff) => diff.path === prefer);
    openFileAt(index >= 0 ? index : 0);
  }, [loading, error, diffs.length, listedDiffs, activeIndex, openFileAt]);
  const onFilesKeyDown = (e: React.KeyboardEvent) => {
    if (list.onKeyDown(e)) {
      dismissHints();
      requestAnimationFrame(() => {
        filesRef.current
          ?.querySelector('[data-selected-file-row]')
          ?.scrollIntoView({ block: 'nearest' });
      });
      return;
    }
    if (takeColumnArrow(e, 'files', useUi.getState())) return;
    if (e.key === 'Enter' && listedDiffs.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      openFileAt(activeIndex < 0 ? 0 : activeIndex);
    }
  };

  const [stashFileMenu, setStashFileMenu] = useState<{
    x: number;
    y: number;
    path: string;
    paths: string[];
    folder?: boolean;
  } | null>(null);
  const [fileMenu, setFileMenu] = useState<{
    x: number;
    y: number;
    path: string;
    /** Absent on a directory row, which the gate then refuses. */
    status?: CommitFileInfo['status'];
    folder?: boolean;
  } | null>(null);
  const openListedMenu = (
    event: React.MouseEvent,
    path: string,
    paths: string[],
    folder = false,
    status?: CommitFileInfo['status'],
  ) => {
    if (stash) {
      setStashFileMenu({ x: event.clientX, y: event.clientY, path, paths, folder });
    } else {
      setFileMenu({ x: event.clientX, y: event.clientY, path, status, folder });
    }
  };
  const restoreFromStash = async (files: string[]) => {
    if (!stash || files.length === 0) return;
    try {
      await ipc.stashRestoreFiles(repoPath, stash.index, files);
      await refreshStatus();
      toast.success(
        files.length === 1
          ? `Applied ${basename(files[0])} from the stash`
          : `Applied ${files.length} files from the stash`,
        { description: 'The stash itself is unchanged.' },
      );
      setPicked(new Set());
    } catch (error) {
      toast.error(`Apply failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const renderDiffRow = (diff: CommitFileInfo, depth?: number) => {
    const diffOid = diff.sourceOid ?? commit.oid;
    const active = fileHighlighted(
      folderCursor ?? groupCursor,
      cursorPath === diff.path && cursorOid === diffOid,
    );
    return (
      <PathTip key={diff.path} path={diff.path} kind={diff.status}>
        <FileListRow
          path={diff.path}
          kind={diff.status}
          showDir={!fileTree}
          data-active-file={active || undefined}
          data-selected-file-row={active || undefined}
          className={cn(
            'group text-left',
            active ? 'bg-list-selected text-foreground' : 'hover:bg-list-hover',
            stash && picked.has(diff.path) && !active && 'bg-accent-5',
          )}
          style={fileTree && depth !== undefined ? { paddingLeft: treeIndent(depth) } : undefined}
          onContextMenu={(e) => {
            e.preventDefault();
            openListedMenu(e, diff.path, [diff.path], false, diff.status);
          }}
          onClick={(e) => {
            if (stash && (e.shiftKey || e.metaKey || e.ctrlKey)) {
              list.clearOutline();
              togglePick(diff.path, e.shiftKey);
              return;
            }
            list.land(diffKey(diff), 'now');
          }}
          leading={
            stash ? (
              <Checkbox
                checked={picked.has(diff.path)}
                aria-label={`Select ${diff.path} to apply`}
                onCheckedChange={() => togglePick(diff.path, false)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey) {
                    e.preventDefault();
                    togglePick(diff.path, true);
                  }
                }}
              />
            ) : null
          }
          trailing={
            <Fragment>
              {diff.additions > 0 && (
                <span className="shrink-0 font-mono text-[11px] text-success">
                  +{diff.additions}
                </span>
              )}
              {diff.deletions > 0 && (
                <span className="shrink-0 font-mono text-[11px] text-danger">
                  −{diff.deletions}
                </span>
              )}
              {active ? (
                <ChevronDown className="size-3.5 shrink-0 text-faint" aria-hidden />
              ) : (
                <ChevronRight className="size-3.5 shrink-0 text-faint" aria-hidden />
              )}
              {stash && (
                <Button
                  variant="ghost"
                  aria-label={`Apply ${diff.path} from the stash`}
                  className="size-5 shrink-0 p-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                  onClick={() => void restoreFromStash([diff.path])}
                >
                  <ArchiveRestore className="size-3.5 text-primary" />
                </Button>
              )}
            </Fragment>
          }
        />
      </PathTip>
    );
  };

  const explain = async () => {
    const key = explainKey;
    if (aiBusy) {
      useAiWork.getState().stopExplain(key);
      return;
    }
    if (!aiReady) return;
    useSettings.getState().markAiUsed();
    const run = useAiWork.getState().startExplain(key);
    const stillRunning = () => useAiWork.getState().isExplainRun(key, run);
    try {
      const fullDiffs = await ipc.diffCommit(repoPath, commit.oid);
      if (!stillRunning()) return;
      const text = await aiCapabilities.explainDiff(getAiProvider(), diffToText(fullDiffs));
      if (stillRunning()) {
        useAiWork.getState().setExplain(key, text);
        setAiExpanded(true);
      }
    } catch (error) {
      if (stillRunning()) {
        toast.error(
          `AI request failed: ${(error as { message?: string } | null)?.message ?? String(error)}`,
        );
      }
    } finally {
      useAiWork.getState().endExplain(key, run);
    }
  };

  const committerNote =
    commit.committer.email !== commit.author.email
      ? `Committed by ${commit.committer.name}`
      : undefined;
  /** Nothing to read below the summary strip, so the message pane is a header only. */
  const messageCollapsed = !commit.body?.trim() && tags.length === 0;
  const splitLayout = useDefaultLayout({
    id: 'angkorgit-commit-details',
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
  });

  /** The rewrite item and its gate. Null whenever the menu is closed. */
  const unstageTarget = fileMenu
    ? {
        repoPath,
        commit,
        filePath: fileMenu.path,
        status: fileMenu.status,
        unpushed: unpushedOids.includes(commit.oid),
      }
    : null;
  const unstageGate = unstageTarget ? unstageFromCommitGate(unstageTarget) : null;

  return (
    <div className="flex h-full flex-col">
      {/* One merged pane bar (title + count + summary + tools + group/fold + close).
          Living above the scroll keeps it always visible and gives the file filter
          below room for its focus ring. */}
      <PaneHeader>
        <InspectorTitle>{title}</InspectorTitle>
        {!loading && !error && (
          <span className="text-xs font-semibold uppercase tracking-wide text-faint">
            {filtering ? (
              <Fragment>
                {shownDiffs.length}{' '}
                <span className="font-normal normal-case tracking-normal">of {diffs.length}</span>
              </Fragment>
            ) : (
              diffs.length
            )}
          </span>
        )}
        <span className="ml-auto flex min-w-0 items-center gap-3 text-[11px] font-normal">
          {loading ? (
            <span className="text-faint">Loading…</span>
          ) : error ? null : (
            <ChangeSummary files={diffs} />
          )}
          <span className="flex shrink-0 items-center gap-0.5">
            <InspectorFileListTools />
            {/* Group (flat) / Fold (tree) share one fixed slot after the tools, so
                switching mode never nudges Back beside it. */}
            {!loading && !error && diffs.length > 0 && (
              <span className="flex w-7 items-center justify-center">
                {fileTree ? (
                  <FileTreeFoldButton
                    state={foldState}
                    onFold={(mode) => setFold((f) => nextFold(f, mode))}
                  />
                ) : (
                  <Hint label="Group by change">
                    <ToggleButton
                      pressed={fileGroup}
                      aria-label="Group files by change"
                      onClick={() => setFileGroup(!fileGroup)}
                    >
                      <Boxes className="size-3.5" />
                    </ToggleButton>
                  </Hint>
                )}
              </span>
            )}
            <span className="mx-1 h-4 w-px bg-border-subtle" />
            {back}
          </span>
        </span>
      </PaneHeader>
      {!loading && !error && fileFilterOpen && (
        <div className="shrink-0 px-2 py-1.5">
          <SearchInput
            value={fileQuery}
            onChange={setFileQuery}
            onClose={() => useUi.getState().setFileFilterOpen(false)}
            focusSeq={fileFilterFocusSeq}
            placeholder="Filter files…"
          />
        </div>
      )}
      <Group
        orientation="vertical"
        id="angkorgit-commit-details"
        className="min-h-0 flex-1"
        defaultLayout={splitLayout.defaultLayout}
        onLayoutChanged={splitLayout.onLayoutChanged}
      >
        <Panel id="files" defaultSize="72%" minSize="30%" className="min-h-0">
          <ScrollView
            ref={filesRef}
            // grouped: sticky group headers fill the top edge, so skip the top inset.
            topFlush={grouped}
            tabIndex={0}
            aria-label="Commit files"
            onKeyDown={onFilesKeyDown}
            onPointerDown={() => filesRef.current?.focus({ preventScroll: true })}
            className={cn(
              'h-full rounded-shape px-2 outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset focus-visible:ring-focus-ring',
              // Group headers sit at the scroll top now (no in-scroll pane header);
              // clear them when ↑/↓ scrolls a row into view.
              grouped && 'scroll-pt-7',
            )}
          >
            {stash && !loading && !error && diffs.length > 0 && (
              <div className="mb-1.5 flex min-h-7 items-center gap-2 rounded-shape border border-border-subtle bg-surface-raised px-2 py-1 text-[11px]">
                {picked.size === 0 ? (
                  <Fragment>
                    <span className="min-w-0 flex-1 text-faint">
                      This is a stash. Tick files to apply only those to the working copy.
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 shrink-0 px-2 text-[11px]"
                      onClick={() => setPicked(new Set(listedDiffs.map((d) => d.path)))}
                    >
                      Select all
                    </Button>
                  </Fragment>
                ) : (
                  <Fragment>
                    <span className="min-w-0 flex-1 text-muted">
                      {picked.size} of {diffs.length} selected
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 shrink-0 px-2 text-[11px]"
                      onClick={() => setPicked(new Set())}
                    >
                      Clear
                    </Button>
                    <Button
                      size="sm"
                      className="h-6 shrink-0 px-2 text-[11px]"
                      onClick={() => void restoreFromStash([...picked])}
                    >
                      <ArchiveRestore className="size-3" /> Apply {picked.size}{' '}
                      {picked.size === 1 ? 'file' : 'files'}
                    </Button>
                  </Fragment>
                )}
              </div>
            )}
            {loading ? (
              <div className="space-y-1">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-7 animate-pulse rounded-shape bg-surface-raised" />
                ))}
              </div>
            ) : error ? (
              <div className="flex items-center gap-2 px-2 py-1.5">
                <span className="min-w-0 flex-1 text-xs text-danger [overflow-wrap:anywhere]">
                  Could not load changes: {error}
                </span>
                <Button variant="ghost" size="sm" className="shrink-0" onClick={onRetry}>
                  Retry
                </Button>
              </div>
            ) : listedDiffs.length === 0 && filtering ? (
              <p className="px-2 py-1.5 text-xs text-faint">No files match the filter.</p>
            ) : listedDiffs.length === 0 ? (
              <PaneEmpty
                column
                icon={<FileText />}
                title="No files"
                description="This commit did not change any files."
              />
            ) : fileTree ? (
              <FileTree
                items={listedDiffs}
                pathOf={diffPath}
                fileKey={diffKey}
                navRef={treeNavRef}
                folderCursor={folderCursor}
                activeFileKey={cursorPath ? `${cursorPath}\0${cursorOid || commit.oid}` : null}
                onFolderCursor={list.onFolderCursor}
                onActivateFile={(diff, further) => {
                  list.land(diffKey(diff), fileViewFollowMode(further));
                }}
                renderFile={renderDiffRow}
                onFolderContextMenu={(event, folder) => {
                  const paths = collectFolderItems(folder).map((item) => item.path);
                  openListedMenu(event, folder.path, paths, true);
                }}
                fold={fold}
                onFoldState={setFoldState}
              />
            ) : fileGroups ? (
              // ponytail: grouped lists skip the 200-row virtualizer. Flatten header+file
              // rows into one virtualizer if a grouped commit ever feels slow.
              // top-0: no in-scroll pane header above these any more.
              <FileStatusGroups
                groups={fileGroups}
                collapsed={collapsed}
                onToggle={toggleGroup}
                activeStatus={groupCursor}
                renderFile={renderDiffRow}
                pathOf={diffPath}
                matchesSelection={(diff) =>
                  cursorPath === diff.path && cursorOid === (diff.sourceOid ?? commit.oid)
                }
                headerClassName="top-0"
              />
            ) : listedDiffs.length > VIRTUAL_FILE_THRESHOLD ? (
              <VirtualFileRows diffs={listedDiffs} scrollRef={filesRef} renderRow={renderDiffRow} />
            ) : (
              listedDiffs.map((diff) => renderDiffRow(diff))
            )}
          </ScrollView>
        </Panel>
        <ResizeSeparator className="h-px !bg-border-subtle" aria-label="Resize commit message" />
        <Panel
          id="message"
          defaultSize={messageCollapsed ? '32px' : '28%'}
          minSize={messageCollapsed ? '32px' : '16%'}
          // The cap, not a class, is what collapses this: the saved layout is shared by
          // every commit, and `defaultSize` only applies when there is none (#135).
          maxSize={messageCollapsed ? '32px' : undefined}
          className="flex min-h-0 flex-col bg-surface-raised"
        >
          <div className="flex h-8 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border-subtle px-3">
            <Avatar name={commit.author.name} email={commit.author.email} size={20} />
            <Hint label={commit.summary} triggerClassName="min-w-0 max-w-64 flex-1">
              <span className="block min-w-0 cursor-text select-text truncate text-xs font-semibold text-foreground">
                <IssueText text={commit.summary} issues={commitIssues} />
              </span>
            </Hint>
            <span
              className="max-w-[7rem] shrink-0 select-text truncate text-[11px] font-medium text-foreground"
              title={committerNote}
            >
              {commit.author.name}
            </span>
            <RelativeTime
              time={commit.author.time}
              className="select-text text-[11px] text-faint"
            />
            <Hint label="Copy full hash" triggerClassName="shrink-0">
              <button
                type="button"
                className="flex h-5 items-center gap-1 rounded-shape-sm border border-border bg-surface px-1.5 font-mono text-[10px] text-muted hover:text-foreground"
                aria-label="Copy commit hash"
                onClick={() => {
                  void copyToClipboard(commit.oid, 'Commit hash copied');
                }}
              >
                {commit.shortOid} <Copy className="size-2.5" />
              </button>
            </Hint>
            {commit.parents.map((parent) => (
              <button
                key={parent}
                type="button"
                className="flex h-5 shrink-0 items-center rounded-shape-sm border border-border-subtle bg-surface px-1.5 font-mono text-[10px] text-muted hover:text-foreground"
                onClick={() => select(parent)}
                title="Show this commit"
              >
                {parent.slice(0, 7)}
              </button>
            ))}
            {nonTagRefs.map((ref) => (
              <Badge
                key={ref.name}
                tone={ref.kind === 'remoteBranch' ? 'info' : 'success'}
                className="max-w-36 shrink-0"
              >
                {ref.kind === 'remoteBranch' && <Cloud className="size-2.5 shrink-0" />}
                {(ref.kind === 'localBranch' || ref.kind === 'head') && (
                  <Monitor className="size-2.5 shrink-0" />
                )}
                <span className="truncate font-mono">{ref.shorthand}</span>
              </Badge>
            ))}
            <Hint
              label={canReword ? 'Edit the commit message' : 'Already pushed to a remote'}
              triggerClassName="ml-auto shrink-0"
            >
              <Button
                variant="ghost"
                size="icon-sm"
                className="h-6 w-6"
                aria-label={canReword ? 'Edit the commit message' : 'Already pushed to a remote'}
                disabled={!canReword}
                onClick={openReword}
              >
                <MessageCircleDashedCheck className="size-3.5" />
              </Button>
            </Hint>
            {(aiReady || aiBusy) && (
              <Hint
                label={aiBusy ? 'Stop explaining' : 'Explain this commit with AI'}
                triggerClassName="shrink-0"
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-6 w-6"
                  aria-label={aiBusy ? 'Stop explaining' : 'Explain this commit with AI'}
                  onClick={() => void explain()}
                  disabled={loading && !aiBusy}
                >
                  {aiBusy ? (
                    <Logo size={14} animated="loop" className="logo-draw-loop" />
                  ) : (
                    <Sparkles className="size-3.5 text-primary" />
                  )}
                </Button>
              </Hint>
            )}
          </div>
          {(commit.body?.trim() || tags.length > 0) && (
            <div className="flex min-h-0 flex-1 flex-col">
              {commit.body?.trim() ? (
                <div
                  tabIndex={0}
                  data-select-scope
                  aria-label="Commit message"
                  aria-readonly="true"
                  className={cn(
                    'min-h-0 cursor-text overflow-y-auto break-words rounded-shape px-2.5 py-2 font-sans text-xs leading-5 text-muted outline-none',
                    'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
                    commit.body.trim().split('\n').length > 6 ? 'flex-1' : 'shrink-0',
                  )}
                >
                  <CommitBody text={commit.body} issues={commitIssues} />
                </div>
              ) : null}
              {tags.length > 0 && (
                <div
                  role="group"
                  aria-label="Commit tags"
                  className="flex shrink-0 items-start gap-1.5 border-t border-border-subtle px-2.5 pb-1.5 pt-1.5 text-muted"
                >
                  <TagIcon className="mt-0.5 size-3 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        'flex flex-wrap gap-1.5',
                        tags.length > 3 &&
                          (tagsExpanded ? 'max-h-24 overflow-y-auto' : 'max-h-10 overflow-hidden'),
                      )}
                    >
                      {tags.map((tag) => {
                        const packageTag = splitNpmPackageTag(tag.shorthand);
                        return (
                          <Badge
                            key={tag.name}
                            tone="primary"
                            className="max-w-full rounded-shape-sm px-1.5 py-0 text-[10px] font-normal leading-4"
                          >
                            {packageTag ? (
                              <span className="break-all font-mono">
                                <span className="text-primary">{packageTag.packageName}</span>
                                <span className="text-muted">@{packageTag.version}</span>
                              </span>
                            ) : (
                              <span className="break-all font-mono">{tag.shorthand}</span>
                            )}
                          </Badge>
                        );
                      })}
                    </div>
                    {tags.length > 3 && (
                      <button
                        type="button"
                        className="mt-0.5 rounded-shape-sm text-[10px] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                        aria-expanded={tagsExpanded}
                        onClick={() => setTagsExpanded((expanded) => !expanded)}
                      >
                        {tagsExpanded ? 'Show fewer tags' : `Show all ${tags.length} tags`}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>
      </Group>
      <AiResultDialog
        open={aiExpanded && !!aiText}
        onOpenChange={(open) => !open && setAiExpanded(false)}
        title="AI explanation"
        icon={<Sparkles className="size-4 text-primary" />}
        text={aiText ?? ''}
      />
      {stashFileMenu && (
        <ContextMenu x={stashFileMenu.x} y={stashFileMenu.y} onClose={() => setStashFileMenu(null)}>
          <FileMenuLabel path={stashFileMenu.path} folder={stashFileMenu.folder} />
          <DropdownMenuItem
            disabled={stashFileMenu.paths.length === 0}
            onClick={() => void restoreFromStash(stashFileMenu.paths)}
          >
            <ArchiveRestore />{' '}
            {stashFileMenu.folder
              ? 'Apply this folder to the working copy'
              : 'Apply this file to the working copy'}
          </DropdownMenuItem>
          {picked.size > 1 && picked.has(stashFileMenu.path) && (
            <DropdownMenuItem onClick={() => void restoreFromStash([...picked])}>
              <ArchiveRestore /> Apply {picked.size} selected files
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <FileActionsMenu
            repoPath={repoPath}
            filePath={stashFileMenu.path}
            source="inspector-stash"
            externalEditor={externalEditor}
            remotes={remotes}
            headBranch={repo?.headBranch ?? null}
            folder={stashFileMenu.folder}
          />
        </ContextMenu>
      )}
      {fileMenu && (
        <ContextMenu x={fileMenu.x} y={fileMenu.y} onClose={() => setFileMenu(null)}>
          <FileMenuLabel path={fileMenu.path} folder={fileMenu.folder} />
          {unstageTarget && unstageGate && (
            <Fragment>
              <Hint
                side="right"
                triggerClassName="block w-full"
                label={
                  unstageGate.ok
                    ? 'Rewrite this commit without the file and put its changes back in Changes, unstaged.'
                    : unstageGate.reason
                }
              >
                <DropdownMenuItem
                  disabled={!unstageGate.ok}
                  onClick={() => {
                    setFileMenu(null);
                    void unstageFileFromCommit(unstageTarget);
                  }}
                >
                  <FileOutput /> Take out of commit
                </DropdownMenuItem>
              </Hint>
              <DropdownMenuSeparator />
            </Fragment>
          )}
          <FileActionsMenu
            repoPath={repoPath}
            filePath={fileMenu.path}
            source="inspector"
            externalEditor={externalEditor}
            remotes={remotes}
            headBranch={repo?.headBranch ?? null}
            folder={fileMenu.folder}
            blameAtOid={commit.oid}
          />
        </ContextMenu>
      )}
    </div>
  );
}
