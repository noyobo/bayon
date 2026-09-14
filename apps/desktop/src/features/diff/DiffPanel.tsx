import { type CommitFileInfo, canBlameWorkingCopy, type FileDiff } from '@angkorgit/core';
import {
  Badge,
  Button,
  cn,
  ContextMenu,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Hint,
  Kbd,
  PaneEmpty,
  Separator,
  Spinner,
} from '@angkorgit/design-system';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  Copy,
  Eraser,
  FileText,
  History,
  Menu,
  Minus,
  Plus,
  Rows3,
  TextSelect,
  UserRoundSearch,
  WholeWord,
  WrapText,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { FileMenuLabel } from '@/components/FileMenuLabel';
import { FilePathLabel } from '@/components/FilePathLabel';
import { FileTypeIcon } from '@/components/FileTypeIcon';
import { StageButton, StageIcon } from '@/components/StageButton';
import { ipc } from '@/core/ipc';
import { FileActionsMenu } from '@/features/file-actions/FileActionsMenu';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { type CenterDiffTarget, useUi } from '@/features/ui/store';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';
import { useShortcuts } from '@/shared/useShortcuts';
import { DiffFileSize } from './DiffFileSize';
import { changeBlocks, DiffMinimap, scrollToFraction } from './DiffMinimap';
import { DiffViewer } from './DiffViewer';
import { useDiffSelectAll } from './diffCopy';
import { useDiffFind } from './diffSearch';
import { wrapUnavailable } from './diffShared';
import { useExpandedDiff } from './textDiffExpansion';
import type { LineMenuInfo } from './VirtualDiff';

function nonemptyDiff(diff: FileDiff | null): FileDiff | null {
  if (!diff) return null;
  if (
    diff.hunks.length === 0 &&
    diff.additions === 0 &&
    diff.deletions === 0 &&
    !diff.isBinary &&
    !diff.isImage
  ) {
    return null;
  }
  return diff;
}

function HunkAction({ staged, onClick }: { staged: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={staged ? 'Unstage hunk' : 'Stage hunk'}
      className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] leading-5 text-faint hover:text-foreground"
      onClick={onClick}
    >
      <StageIcon staged={staged} className="size-3" />
      {staged ? 'Unstage hunk' : 'Stage hunk'}
    </button>
  );
}

function DiffSide({
  label,
  shown,
  scrollRef,
  search,
  onExpand,
  lineCount,
  hunkActions,
  onLineContextMenu,
  highlightHunk,
}: {
  label: string;
  shown: FileDiff;
  scrollRef: React.RefObject<HTMLDivElement>;
  search?: ReturnType<typeof useDiffFind>['search'];
  onExpand?: (hunkIndex: number, kind: 'up' | 'down') => void;
  lineCount: number | null;
  hunkActions?: (hunkIndex: number) => React.ReactNode;
  onLineContextMenu: (event: React.MouseEvent, info: LineMenuInfo) => void;
  highlightHunk?: number | null;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col border-b border-border-subtle last:border-b-0">
      <div className="flex h-6 shrink-0 items-center bg-surface-raised/60 px-3 font-mono text-[10px] leading-5 text-faint">
        {label}
      </div>
      <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <DiffViewer
          diff={shown}
          scrollRef={scrollRef}
          search={search}
          onExpand={onExpand}
          newLineCount={lineCount}
          hunkActions={hunkActions}
          onLineContextMenu={onLineContextMenu}
          highlightHunk={highlightHunk}
        />
      </div>
    </div>
  );
}

export function DiffPanel({ target }: { target: CenterDiffTarget }) {
  const repo = useRepo((s) => s.repo);
  const remotes = useRepo((s) => s.remotes);
  const status = useRepo((s) => s.status);
  const statusVersion = useRepo((s) => s.statusVersion);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const openFileHistory = useUi((s) => s.openFileHistory);
  const openBlame = useUi((s) => s.openBlame);
  const externalEditor = useSettings((s) => s.externalEditor);
  const diffView = useUi((s) => s.diffView);
  const setDiffView = useUi((s) => s.setDiffView);
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
  const [diff, setDiff] = useState<FileDiff | null>(null);
  const [fileText, setFileText] = useState<string | null>(null);
  const [unstagedDiff, setUnstagedDiff] = useState<FileDiff | null>(null);
  const [stagedDiff, setStagedDiff] = useState<FileDiff | null>(null);
  const [unstagedText, setUnstagedText] = useState<string | null>(null);
  const [stagedText, setStagedText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const loadedKey = useRef<string | null>(null);
  const requestSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const unstagedScrollRef = useRef<HTMLDivElement>(null!);
  const stagedScrollRef = useRef<HTMLDivElement>(null!);
  const [highlightHunk, setHighlightHunk] = useState<number | null>(null);
  const [changeIndex, setChangeIndex] = useState(-1);
  const [lineMenu, setLineMenu] = useState<{
    x: number;
    y: number;
    info: LineMenuInfo;
    selection: string;
    ranges: Range[];
    staged: boolean;
  } | null>(null);
  useKeepSelection(lineMenu?.ranges ?? null);
  const path = repo?.path ?? '';
  const isWorkingCopy = target.oid === undefined && !target.fromOid;
  const isRange = !!(target.fromOid && target.toOid);
  const commitExp = useExpandedDiff(isWorkingCopy ? null : diff, fileText, fullFileDiff);
  const unstagedExp = useExpandedDiff(
    isWorkingCopy ? unstagedDiff : null,
    unstagedText,
    fullFileDiff,
  );
  const stagedExp = useExpandedDiff(isWorkingCopy ? stagedDiff : null, stagedText, fullFileDiff);
  const mixed = isWorkingCopy && !!unstagedExp.shown && !!stagedExp.shown;
  const statusFile = status?.files.find((f) => f.path === target.path);
  const canBlame = !isWorkingCopy || !statusFile || canBlameWorkingCopy(statusFile);
  const shown = isWorkingCopy
    ? ((target.staged ? stagedExp.shown : unstagedExp.shown) ??
      unstagedExp.shown ??
      stagedExp.shown)
    : commitExp.shown;
  const expandable = isWorkingCopy
    ? unstagedExp.expandable || stagedExp.expandable
    : commitExp.expandable;
  const expand = isWorkingCopy
    ? target.staged
      ? stagedExp.expand
      : unstagedExp.expand
    : commitExp.expand;
  const lineCount = isWorkingCopy
    ? ((target.staged ? stagedExp.lineCount : unstagedExp.lineCount) ??
      unstagedExp.lineCount ??
      stagedExp.lineCount)
    : commitExp.lineCount;
  const findScrollRef = mixed ? (target.staged ? stagedScrollRef : unstagedScrollRef) : scrollRef;
  const textDiff = shown && !shown.isBinary && !shown.isImage ? shown : null;
  const { findBar, search } = useDiffFind(
    textDiff,
    findScrollRef,
    expandable && !fullFileDiff ? lineCount : null,
  );
  const { selectAllOverlay, selectSide } = useDiffSelectAll(textDiff, findScrollRef);
  const [commitFileList, setCommitFileList] = useState<CommitFileInfo[]>([]);
  const commitFiles = useMemo(() => commitFileList.map((f) => f.path), [commitFileList]);

  useEffect(() => {
    if (!path) {
      setCommitFileList([]);
      return;
    }
    if (target.oid) {
      let cancelled = false;
      void ipc
        .commitFiles(path, target.oid)
        .then((files) => {
          if (!cancelled) setCommitFileList(files);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    if (isRange) {
      let cancelled = false;
      void ipc
        .rangeDiff(path, target.fromOid!, target.toOid!)
        .then((diffs) => {
          if (!cancelled) {
            setCommitFileList(
              diffs.map((d) => ({
                path: d.path,
                oldPath: d.oldPath ?? null,
                status: d.status as CommitFileInfo['status'],
                additions: d.additions,
                deletions: d.deletions,
                isBinary: d.isBinary,
                isImage: d.isImage,
                sourceOid: undefined,
              })),
            );
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    setCommitFileList([]);
  }, [path, target.oid, isRange, target.fromOid, target.toOid]);

  const workingSiblings = useMemo(
    () =>
      isWorkingCopy && status
        ? status.files.filter((f) => (target.staged ? f.staged : f.unstaged)).map((f) => f.path)
        : [],
    [isWorkingCopy, status, target.staged],
  );
  const siblings = isWorkingCopy ? workingSiblings : commitFiles;
  const fileIndex = siblings.indexOf(target.path);

  const goFile = (direction: 1 | -1) => {
    if (fileIndex < 0) return;
    const next = siblings[fileIndex + direction];
    if (!next) return;
    if (target.oid) {
      openCenterDiff({
        path: next,
        oid: target.oid,
        oldPath: commitFileList.find((f) => f.path === next)?.oldPath ?? null,
      });
    } else {
      const staged = target.staged ?? false;
      useUi.getState().selectFile({ path: next, staged });
      openCenterDiff({ path: next, staged });
    }
  };

  const goFileRef = useRef(goFile);
  goFileRef.current = goFile;
  const jumpChangeRef = useRef<(direction: 1 | -1) => void>(() => {});

  useShortcuts(
    useMemo(
      () => [
        { combo: '[', handler: () => goFileRef.current(-1), skipInInput: true },
        { combo: ']', handler: () => goFileRef.current(1), skipInInput: true },
        { combo: 'p', handler: () => jumpChangeRef.current(-1), skipInInput: true },
        { combo: 'n', handler: () => jumpChangeRef.current(1), skipInInput: true },
      ],
      [],
    ),
  );

  useEffect(() => {
    if (!isWorkingCopy || !status) return;
    const entry = status.files.find((f) => f.path === target.path);
    const stillHasThisSide = target.staged ? !!entry?.staged : !!entry?.unstaged;
    if (stillHasThisSide) return;
    const hasOtherSide = target.staged ? !!entry?.unstaged : !!entry?.staged;
    if (hasOtherSide) openCenterDiff({ path: target.path, staged: !target.staged });
    else closeCenterDiff();
  }, [status, isWorkingCopy, target.path, target.staged, openCenterDiff, closeCenterDiff]);

  const blocks = useMemo(
    () => (shown && !shown.isBinary && !shown.isImage ? changeBlocks(shown, diffView) : []),
    [shown, diffView],
  );

  const autoJumpKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!shown || loading) return;
    const key = `${path}|${target.path}|${target.oid ?? ''}|${target.staged ?? false}`;
    if (autoJumpKey.current === key) return;
    const el = findScrollRef.current;
    if (!el) return;
    autoJumpKey.current = key;
    const apply = () => {
      setChangeIndex(-1);
      setHighlightHunk(null);
      if (blocks.length > 0) scrollToFraction(el, blocks[0].fraction, 'auto');
      else el.scrollTo({ top: 0 });
    };
    apply();
    const applied = el.scrollTop;
    requestAnimationFrame(() => {
      if (autoJumpKey.current === key && applied > 0 && el.scrollTop === 0) apply();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, loading, blocks]);

  const jumpChange = (direction: 1 | -1) => {
    const el = findScrollRef.current;
    const next = changeIndex < 0 ? (direction === 1 ? 0 : -1) : changeIndex + direction;
    if (!el || next < 0 || next >= blocks.length) return;
    setChangeIndex(next);
    setHighlightHunk(blocks[next].hunkIndex);
    scrollToFraction(el, blocks[next].fraction);
  };
  jumpChangeRef.current = jumpChange;

  const canPrevChange = changeIndex > 0;
  const canNextChange = changeIndex < blocks.length - 1;

  const statusEntry = isWorkingCopy ? status?.files.find((f) => f.path === target.path) : undefined;
  const statusSignature = isWorkingCopy
    ? `${statusEntry?.staged ?? ''}|${statusEntry?.unstaged ?? ''}|${statusVersion}`
    : '';

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    const seq = ++requestSeq.current;
    const key = `${path}|${target.path}|${target.oid ?? ''}|${target.fromOid ?? ''}|${target.toOid ?? ''}|${target.staged ?? false}|${reloadToken}`;
    if (loadedKey.current !== key) setLoading(true);
    const run = async () => {
      try {
        if (isWorkingCopy) {
          const [unstaged, staged] = await Promise.all([
            ipc.diffFile(path, target.path, false).then(nonemptyDiff),
            ipc.diffFile(path, target.path, true).then(nonemptyDiff),
          ]);
          if (cancelled || seq !== requestSeq.current) return;
          setUnstagedDiff(unstaged);
          setStagedDiff(staged);
          setDiff((target.staged ? staged : unstaged) ?? unstaged ?? staged);
        } else {
          let next: FileDiff | null = null;
          if (isRange && target.fromOid && target.toOid) {
            const diffs = await ipc.rangeDiff(path, target.fromOid, target.toOid);
            const match = diffs.find((d) => d.path === target.path);
            next = match ? nonemptyDiff(match) : null;
          } else if (target.oid) {
            next = nonemptyDiff(
              await ipc.commitFileDiff(path, target.oid, target.path, target.oldPath ?? null),
            );
          }
          if (cancelled || seq !== requestSeq.current) return;
          setUnstagedDiff(null);
          setStagedDiff(null);
          setDiff(next);
        }
        if (cancelled || seq !== requestSeq.current) return;
        setLoadError(null);
        loadedKey.current = key;
      } catch (error) {
        if (!cancelled && seq === requestSeq.current) {
          setLoadError(String((error as { message?: string }).message ?? error));
          setDiff(null);
          setUnstagedDiff(null);
          setStagedDiff(null);
          loadedKey.current = key;
        }
      } finally {
        if (!cancelled && seq === requestSeq.current) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, target.path, target.oid, target.staged, reloadToken, statusSignature]);

  useEffect(() => {
    if (!path) {
      setFileText(null);
      setUnstagedText(null);
      setStagedText(null);
      return;
    }
    let cancelled = false;
    if (isWorkingCopy) {
      setFileText(null);
      void Promise.all([
        ipc.diffFileText(path, target.path, null, false),
        ipc.diffFileText(path, target.path, null, true),
      ])
        .then(([unstaged, staged]) => {
          if (cancelled) return;
          setUnstagedText(unstaged);
          setStagedText(staged);
          setFileText((target.staged ? staged : unstaged) ?? unstaged ?? staged);
        })
        .catch(() => {
          if (cancelled) return;
          setUnstagedText(null);
          setStagedText(null);
          setFileText(null);
        });
      return () => {
        cancelled = true;
      };
    }
    setUnstagedText(null);
    setStagedText(null);
    setFileText(null);
    const rev = target.oid ?? target.toOid ?? null;
    void ipc
      .diffFileText(path, target.path, rev, target.staged ?? false)
      .then((text) => {
        if (!cancelled) setFileText(text);
      })
      .catch(() => {
        if (!cancelled) setFileText(null);
      });
    return () => {
      cancelled = true;
    };
  }, [path, target.path, target.oid, target.toOid, target.staged, reloadToken, statusSignature]);

  const runStage = async (op: () => Promise<unknown>, label: string) => {
    try {
      await op();
      await refreshStatus();
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const openLineMenu = (event: React.MouseEvent, info: LineMenuInfo, staged: boolean) => {
    event.preventDefault();
    setLineMenu({
      x: event.clientX,
      y: event.clientY,
      info,
      selection: window.getSelection()?.toString() ?? '',
      ranges: captureSelectionRanges(),
      staged,
    });
  };

  const hunkActionsFor = (staged: boolean, original: FileDiff | null, current: FileDiff | null) =>
    isWorkingCopy && current === original && !fullFileDiff
      ? (hunkIndex: number) => (
          <HunkAction
            staged={staged}
            onClick={() =>
              void runStage(
                () =>
                  staged
                    ? ipc.unstageHunk(path, target.path, hunkIndex)
                    : ipc.stageHunk(path, target.path, hunkIndex),
                'Hunk operation',
              )
            }
          />
        )
      : undefined;

  return (
    <section className="flex h-full flex-col bg-background" aria-label={`Diff for ${target.path}`}>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="File actions">
              <Menu className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="bottom" compact>
            <FileMenuLabel path={target.path} />
            <FileActionsMenu
              repoPath={path}
              filePath={target.path}
              source="diff-panel"
              externalEditor={externalEditor}
              remotes={remotes}
              headBranch={repo?.headBranch ?? null}
              blameDisabled={!canBlame}
            />
          </DropdownMenuContent>
        </DropdownMenu>
        {isRange ? (
          <Badge tone="neutral" className="font-mono text-[10px]">
            {target.fromOid!.slice(0, 7)}..{target.toOid!.slice(0, 7)}
          </Badge>
        ) : target.oid ? (
          <Badge tone="neutral" className="font-mono">
            {target.oid.slice(0, 8)}
          </Badge>
        ) : mixed ? (
          <Fragment>
            <Badge tone="info">unstaged</Badge>
            <Badge tone="success">staged</Badge>
          </Fragment>
        ) : (
          <Badge tone={target.staged ? 'success' : 'info'}>
            {target.staged ? 'staged' : 'unstaged'}
          </Badge>
        )}
        <Separator orientation="vertical" className="mx-1 h-4" />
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
        <Hint label="File history">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="File history"
            onClick={() => openFileHistory(target.path)}
          >
            <History className="size-3.5" />
          </Button>
        </Hint>
        <Hint
          label={
            !canBlame ? 'No commits to blame yet' : target.oid ? 'Blame at this commit' : 'Blame'
          }
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Blame"
            disabled={!canBlame}
            onClick={() => openBlame(target.path, target.oid ?? null)}
          >
            <UserRoundSearch className="size-3.5" />
          </Button>
        </Hint>
        {blocks.length > 0 && (
          <Fragment>
            <Separator orientation="vertical" className="mx-1 h-4" />
            <Hint
              label={
                !canPrevChange ? (
                  'At the first change'
                ) : (
                  <span className="flex items-center gap-1">
                    Previous change <Kbd>P</Kbd>
                  </span>
                )
              }
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Previous change"
                disabled={!canPrevChange}
                onClick={() => jumpChange(-1)}
              >
                <ChevronUp className="size-4" />
              </Button>
            </Hint>
            <Hint
              label={
                !canNextChange ? (
                  'At the last change'
                ) : (
                  <span className="flex items-center gap-1">
                    Next change <Kbd>N</Kbd>
                  </span>
                )
              }
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Next change"
                disabled={!canNextChange}
                onClick={() => jumpChange(1)}
              >
                <ChevronDown className="size-4" />
              </Button>
            </Hint>
          </Fragment>
        )}
        {siblings.length > 1 && fileIndex >= 0 && (
          <Fragment>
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
            <span className="text-[10px] tabular-nums text-faint">
              {fileIndex + 1} of {siblings.length}
            </span>
            <Hint
              label={
                fileIndex >= siblings.length - 1 ? (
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
                disabled={fileIndex >= siblings.length - 1}
                onClick={() => goFile(1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </Hint>
          </Fragment>
        )}
        {isWorkingCopy && (
          <div className="ml-auto flex items-center gap-2">
            <Separator orientation="vertical" className="h-4" />
            <StageButton
              staged={!!target.staged}
              onClick={() =>
                void runStage(
                  () =>
                    target.staged
                      ? ipc.unstageFile(path, target.path)
                      : ipc.stageFile(path, target.path),
                  target.staged ? 'Unstage' : 'Stage',
                )
              }
            />
          </div>
        )}
      </div>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3">
        <FileTypeIcon path={target.path} className="size-3.5" />
        <Hint label={target.path} triggerClassName="min-w-0 flex-1" className="font-mono">
          <FilePathLabel path={target.path} className="flex-1 select-none text-xs" />
        </Hint>
        {diff && <DiffFileSize oldBytes={diff.oldBytes} newBytes={diff.newBytes} />}
        {diff && !diff.isBinary && !diff.isImage && (
          <span className="shrink-0 tabular-nums text-xs">
            <span className="text-danger">−{diff.deletions}</span>{' '}
            <span className="text-success">+{diff.additions}</span>
          </span>
        )}
        {blocks.length > 0 && (
          <span className="shrink-0 text-xs text-faint">
            {blocks.length} change{blocks.length === 1 ? '' : 's'}
          </span>
        )}
        <Hint
          label={
            <span className="flex items-center gap-1">
              Back to graph <Kbd>Esc</Kbd>
            </span>
          }
        >
          <Button variant="ghost" size="icon-sm" aria-label="Close diff" onClick={closeCenterDiff}>
            <X className="size-4" />
          </Button>
        </Hint>
      </div>

      <div className={cn('relative flex min-h-0 flex-1', mixed && 'flex-col')}>
        {findBar}
        {selectAllOverlay}
        {mixed && unstagedExp.shown && stagedExp.shown ? (
          <Fragment>
            <DiffSide
              label="Unstaged"
              shown={unstagedExp.shown}
              scrollRef={unstagedScrollRef}
              search={target.staged ? undefined : search}
              onExpand={unstagedExp.expandable && !fullFileDiff ? unstagedExp.expand : undefined}
              lineCount={unstagedExp.expandable && !fullFileDiff ? unstagedExp.lineCount : null}
              hunkActions={hunkActionsFor(false, unstagedDiff, unstagedExp.shown)}
              onLineContextMenu={(e, info) => openLineMenu(e, info, false)}
              highlightHunk={target.staged ? null : highlightHunk}
            />
            <DiffSide
              label="Staged"
              shown={stagedExp.shown}
              scrollRef={stagedScrollRef}
              search={target.staged ? search : undefined}
              onExpand={stagedExp.expandable && !fullFileDiff ? stagedExp.expand : undefined}
              lineCount={stagedExp.expandable && !fullFileDiff ? stagedExp.lineCount : null}
              hunkActions={hunkActionsFor(true, stagedDiff, stagedExp.shown)}
              onLineContextMenu={(e, info) => openLineMenu(e, info, true)}
              highlightHunk={target.staged ? highlightHunk : null}
            />
          </Fragment>
        ) : (
          <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex h-full items-center justify-center">
                <Spinner className="size-5" />
              </div>
            ) : loadError ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
                <p className="max-w-md text-center text-sm text-danger [overflow-wrap:anywhere]">
                  Could not load the diff: {loadError}
                </p>
                <Button variant="ghost" size="sm" onClick={() => setReloadToken((t) => t + 1)}>
                  Retry
                </Button>
              </div>
            ) : shown ? (
              <DiffViewer
                diff={shown}
                scrollRef={scrollRef}
                search={search}
                onExpand={
                  (isWorkingCopy
                    ? target.staged
                      ? stagedExp.expandable
                      : unstagedExp.expandable
                    : expandable) && !fullFileDiff
                    ? expand
                    : undefined
                }
                newLineCount={
                  (isWorkingCopy
                    ? target.staged
                      ? stagedExp.expandable
                      : unstagedExp.expandable
                    : expandable) && !fullFileDiff
                    ? lineCount
                    : null
                }
                onLineContextMenu={(e, info) => openLineMenu(e, info, target.staged ?? false)}
                hunkActions={hunkActionsFor(
                  target.staged ?? false,
                  isWorkingCopy ? (target.staged ? stagedDiff : unstagedDiff) : diff,
                  shown,
                )}
                highlightHunk={highlightHunk}
              />
            ) : (
              <PaneEmpty
                icon={<Columns2 />}
                title="No diff to show"
                description="The change may already be staged or resolved."
              />
            )}
          </div>
        )}
        {shown && !loading && !mixed && (
          <DiffMinimap diff={shown} view={diffView} scrollRef={scrollRef} />
        )}
      </div>

      {lineMenu && (
        <ContextMenu
          x={lineMenu.x}
          y={lineMenu.y}
          onClose={() => setLineMenu(null)}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          {isWorkingCopy && lineMenu.info.line.kind !== 'context' && (
            <Fragment>
              {lineMenu.staged ? (
                <DropdownMenuItem
                  onClick={() =>
                    void runStage(
                      () =>
                        ipc.unstageLine(
                          path,
                          target.path,
                          lineMenu.info.line.kind,
                          (lineMenu.info.line.kind === 'addition'
                            ? lineMenu.info.line.newLineNo
                            : lineMenu.info.line.oldLineNo) ?? 0,
                        ),
                      'Unstage line',
                    )
                  }
                >
                  <Minus /> Unstage this line
                </DropdownMenuItem>
              ) : (
                <Fragment>
                  <DropdownMenuItem
                    onClick={() =>
                      void runStage(
                        () =>
                          ipc.stageLine(
                            path,
                            target.path,
                            lineMenu.info.line.kind,
                            (lineMenu.info.line.kind === 'addition'
                              ? lineMenu.info.line.newLineNo
                              : lineMenu.info.line.oldLineNo) ?? 0,
                          ),
                        'Stage line',
                      )
                    }
                  >
                    <Plus /> Stage this line
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    destructive
                    onClick={() => {
                      const info = lineMenu.info;
                      void confirmDialog({
                        title: 'Discard this line?',
                        description:
                          'The change on this line will be reverted in your working tree (modified lines are restored to their original text). This cannot be undone.',
                        confirmLabel: 'Discard line',
                        destructive: true,
                      }).then((ok) => {
                        if (ok)
                          void runStage(
                            () =>
                              ipc.discardLine(
                                path,
                                target.path,
                                info.line.kind,
                                (info.line.kind === 'addition'
                                  ? info.line.newLineNo
                                  : info.line.oldLineNo) ?? 0,
                              ),
                            'Discard line',
                          );
                      });
                    }}
                  >
                    <Eraser /> Discard this line…
                  </DropdownMenuItem>
                </Fragment>
              )}
              <DropdownMenuSeparator />
            </Fragment>
          )}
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
