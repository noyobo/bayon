import { type CommitFileInfo, canBlameWorkingCopy } from '@bayon/core';
import {
  Badge,
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Hint,
  Kbd,
  PaneEmpty,
  PaneHeader,
  Separator,
  Stepper,
  ToggleButton,
} from '@bayon/design-system';
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Columns2,
  Copy,
  Eraser,
  FileDiff as FileDiffIcon,
  FileText,
  History,
  Minus,
  Plus,
  TextSelect,
  UserRoundSearch,
} from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { DiffStat } from '@/components/DiffStat';
import { FileLabel } from '@/components/FileMenuLabel';
import { PathTip } from '@/components/FilePathLabel';
import { OpenInEditorButton } from '@/components/OpenInEditorButton';
import { StageButton } from '@/components/StageButton';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { type CenterDiffTarget, useUi } from '@/features/ui/store';
import { copyToClipboard, playSystemSound } from '@/shared/opFeedback';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';
import { useShortcuts } from '@/shared/useShortcuts';
import { DiffFileSize } from './DiffFileSize';
import { DiffMinimap, scrollToFraction } from './DiffMinimap';
import { DiffOptionsToolbar } from './DiffOptionsToolbar';
import { DiffLoadError } from './DiffViewChrome';
import { DiffViewer, type HunkStage } from './DiffViewer';
import { useDiffSelectAll } from './diffCopy';
import { useDiffDocument } from './diffDocument';
import { assembleCommitPaint, assembleWorkingCopyPaint } from './diffPaint';
import { useDiffFind } from './diffSearch';
import { diffSelectionText } from './diffSelection';
import { fileStepHints, wrapUnavailable } from './diffShared';
import {
  applyOriginalHunkIndex,
  buildFlatDiff,
  changeBlocksFromRows,
  type ExpandChrome,
  originalHunkIndexes,
} from './flatDiff';
import type { LineMenuInfo } from './VirtualDiff';

function DiffSideBadge({
  tone,
  label,
  icon,
  pressed,
  onSelect,
}: {
  tone: 'success' | 'info';
  label: string;
  icon: ReactNode;
  pressed?: boolean;
  onSelect?: () => void;
}) {
  const badge = (
    <Badge
      tone={tone}
      aria-label={onSelect ? undefined : label}
      className={cn('gap-0.5 px-1.5', pressed === false && 'opacity-dim')}
    >
      {icon}
    </Badge>
  );
  if (!onSelect) {
    return <Hint label={label}>{badge}</Hint>;
  }
  return (
    <Hint label={label}>
      <button type="button" aria-label={label} aria-pressed={pressed} onClick={onSelect}>
        {badge}
      </button>
    </Hint>
  );
}

export function DiffPanel({ target }: { target: CenterDiffTarget }) {
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const statusVersion = useRepo((s) => s.statusVersion);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const openFileHistory = useUi((s) => s.openFileHistory);
  const openBlame = useUi((s) => s.openBlame);
  const diffView = useUi((s) => s.diffView);
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const scrollRef = useRef<HTMLDivElement>(null!);
  const [changeIndex, setChangeIndex] = useState(-1);
  const [flashChangeIndex, setFlashChangeIndex] = useState<number | null>(null);
  const flashClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (flashClearRef.current) clearTimeout(flashClearRef.current);
    },
    [],
  );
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
  const statusFile = status?.files.find((f) => f.path === target.path);
  const canBlame = !isWorkingCopy || !statusFile || canBlameWorkingCopy(statusFile);
  const statusEntry = isWorkingCopy ? statusFile : undefined;
  const statusSignature = isWorkingCopy
    ? `${statusEntry?.staged ?? ''}|${statusEntry?.unstaged ?? ''}|${statusVersion}`
    : '';
  const doc = useDiffDocument({
    repoPath: path,
    target,
    wholeFile: fullFileDiff,
    ignoreWhitespace,
    refreshKey: statusSignature,
  });
  const {
    shown,
    original,
    expand,
    expandable,
    lineCount,
    sides,
    loading,
    error: loadError,
    reload,
  } = doc;
  const paintSession = isWorkingCopy
    ? assembleWorkingCopyPaint({
        shown,
        sides,
        expand,
        expandable,
        lineCount,
        wholeFile: fullFileDiff,
        onlySide: target.staged ? 'staged' : 'unstaged',
      })
    : assembleCommitPaint(shown, lineCount, expandable, fullFileDiff, expand);
  const paint = paintSession?.diff ?? null;
  const paintExpand = paintSession?.expand ?? null;
  const paintOrigin = paintSession?.origin ?? null;
  const paintChrome: ExpandChrome = paintExpand
    ? { gaps: paintExpand.gaps, eof: paintExpand.eof }
    : null;
  const flatRows =
    paint && !paint.isBinary && !paint.isImage ? buildFlatDiff(paint, diffView, paintChrome) : null;
  // Whole-file merge collapses hunks; map changed lines back to the pre-expand list.
  const stageSource = paintSession?.stageSource ?? (fullFileDiff ? original : null);
  const hunkOfLine = stageSource ? originalHunkIndexes(stageSource) : null;
  if (flatRows && hunkOfLine) applyOriginalHunkIndex(flatRows, hunkOfLine);
  const textDiff = paint && !paint.isBinary && !paint.isImage ? paint : null;
  const { findBar, search } = useDiffFind(textDiff, scrollRef, flatRows);
  const { selectAllOverlay, selectSide } = useDiffSelectAll(textDiff, scrollRef);
  const [commitFileList, setCommitFileList] = useState<CommitFileInfo[]>([]);
  const commitFiles = commitFileList.map((f) => f.path);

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
        .rangeDiff(path, target.fromOid!, target.toOid!, undefined, ignoreWhitespace)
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
  }, [path, target.oid, isRange, target.fromOid, target.toOid, ignoreWhitespace]);

  const workingSiblings =
    isWorkingCopy && status
      ? status.files.filter((f) => (target.staged ? f.staged : f.unstaged)).map((f) => f.path)
      : [];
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

  useShortcuts([
    { combo: '[', handler: () => goFileRef.current(-1), skipInInput: true },
    { combo: ']', handler: () => goFileRef.current(1), skipInInput: true },
    { combo: 'p', handler: () => jumpChangeRef.current(-1), skipInInput: true },
    { combo: 'n', handler: () => jumpChangeRef.current(1), skipInInput: true },
  ]);

  useEffect(() => {
    if (!isWorkingCopy || !status) return;
    const entry = status.files.find((f) => f.path === target.path);
    const stillHasThisSide = target.staged ? !!entry?.staged : !!entry?.unstaged;
    if (stillHasThisSide) return;
    const hasOtherSide = target.staged ? !!entry?.unstaged : !!entry?.staged;
    if (hasOtherSide) {
      openCenterDiff({ path: target.path, staged: !target.staged });
      return;
    }
    const next = status.files.find((f) => f.path !== target.path && (f.staged || f.unstaged));
    if (next) openCenterDiff({ path: next.path, staged: !next.unstaged && !!next.staged });
    else closeCenterDiff();
  }, [status, isWorkingCopy, target.path, target.staged, openCenterDiff, closeCenterDiff]);

  const blocks = flatRows ? changeBlocksFromRows(flatRows) : [];

  const autoJumpKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!paint || loading) return;
    const key = `${path}|${target.path}|${target.oid ?? ''}|${target.staged ?? false}`;
    if (autoJumpKey.current === key) return;
    const el = scrollRef.current;
    if (!el) return;
    autoJumpKey.current = key;
    const apply = () => {
      setChangeIndex(-1);
      setFlashChangeIndex(null);
      if (flashClearRef.current) clearTimeout(flashClearRef.current);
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
    const el = scrollRef.current;
    const next = changeIndex < 0 ? (direction === 1 ? 0 : -1) : changeIndex + direction;
    if (!el || next < 0 || next >= blocks.length) return;
    setChangeIndex(next);
    setFlashChangeIndex(next);
    if (flashClearRef.current) clearTimeout(flashClearRef.current);
    flashClearRef.current = setTimeout(() => setFlashChangeIndex(null), 450);
    scrollToFraction(el, blocks[next].fraction);
  };
  jumpChangeRef.current = jumpChange;

  const canPrevChange = changeIndex > 0;
  const canNextChange = changeIndex < blocks.length - 1;

  const runStage = async (op: () => Promise<unknown>, label: string) => {
    try {
      await op();
      await refreshStatus();
      if (label.startsWith('Discard')) playSystemSound('item-deleted');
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
      selection: diffSelectionText(scrollRef.current) ?? window.getSelection()?.toString() ?? '',
      ranges: captureSelectionRanges(),
      staged,
    });
  };

  const hunkStage: HunkStage | undefined = (() => {
    if (!isWorkingCopy || ignoreWhitespace) return undefined;
    if (paintOrigin) {
      return {
        isStaged: (hunkIndex) => paintOrigin[hunkIndex]?.staged ?? false,
        onToggle: (hunkIndex) => {
          const origin = paintOrigin[hunkIndex];
          if (!origin) return;
          void runStage(
            () =>
              origin.staged
                ? ipc.unstageHunk(path, target.path, origin.index)
                : ipc.stageHunk(path, target.path, origin.index),
            'Hunk operation',
          );
        },
      };
    }
    if (!shown) return undefined;
    const staged = target.staged ?? false;
    return {
      isStaged: () => staged,
      onToggle: (hunkIndex) =>
        void runStage(
          () =>
            staged
              ? ipc.unstageHunk(path, target.path, hunkIndex)
              : ipc.stageHunk(path, target.path, hunkIndex),
          'Hunk operation',
        ),
    };
  })();

  const lineIsStaged = (info: LineMenuInfo) => {
    if (!paint) return target.staged ?? false;
    const hunkIndex = paint.hunks.findIndex((hunk) => hunk.lines.includes(info.line));
    if (paintOrigin && hunkIndex >= 0) return paintOrigin[hunkIndex]?.staged ?? false;
    return target.staged ?? false;
  };

  const hasFileStep = siblings.length > 1 && fileIndex >= 0;
  const hasChangeNav = blocks.length > 0;

  // Hold the island transparent until this commit has a diff, an error, or a
  // settled empty. Switching files keeps the previous paint, so the plate stays.
  if (loading && !paint && !loadError) return <div className="h-full" />;

  return (
    <section
      data-dock-ready
      className="flex h-full flex-col bg-transparent"
      aria-label={`Diff for ${target.path}`}
    >
      <PaneHeader>
        <DiffOptionsToolbar wrapUnavailable={!!textDiff && wrapUnavailable(textDiff)} />
        <Separator orientation="vertical" className="mx-1 h-4" />
        <Hint
          label={
            !expandable
              ? 'Whole file is unavailable for this diff'
              : fullFileDiff
                ? 'Whole file shown — click for changes only'
                : 'Show whole file'
          }
        >
          <ToggleButton
            pressed={fullFileDiff}
            aria-label="Toggle whole file view"
            disabled={!expandable}
            onClick={() => setFullFileDiff(!fullFileDiff)}
          >
            <FileText className="size-3.5" />
          </ToggleButton>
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
        {/* Navigation pins to the right: a fixed edge so repeat clicks never lose the
            button. Change-nav sits left of the file stepper, so a file with no hunks
            only trims the left of this cluster, never the anchored steps. */}
        <div className="ml-auto flex items-center gap-2">
          {hasChangeNav && (
            <Fragment>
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
          {hasFileStep && (
            <Stepper
              noun="File"
              index={fileIndex}
              count={siblings.length}
              onStep={goFile}
              {...fileStepHints(fileIndex, siblings.length)}
            />
          )}
        </div>
      </PaneHeader>
      <PaneHeader>
        <PathTip path={target.path} side="left" triggerClassName="min-w-0 flex-1">
          <FileLabel path={target.path} className="select-none" />
        </PathTip>
        {isWorkingCopy &&
          (statusFile?.staged && statusFile.unstaged ? (
            <Fragment>
              <DiffSideBadge
                tone="success"
                label="staged"
                pressed={!!target.staged}
                onSelect={() => openCenterDiff({ path: target.path, staged: true })}
                icon={<CircleCheck className="size-3" aria-hidden />}
              />
              <DiffSideBadge
                tone="info"
                label="modified"
                pressed={!target.staged}
                onSelect={() => openCenterDiff({ path: target.path, staged: false })}
                icon={<FileDiffIcon className="size-3" aria-hidden />}
              />
            </Fragment>
          ) : (
            <DiffSideBadge
              tone={target.staged ? 'success' : 'info'}
              label={target.staged ? 'staged' : 'modified'}
              icon={
                target.staged ? (
                  <CircleCheck className="size-3" aria-hidden />
                ) : (
                  <FileDiffIcon className="size-3" aria-hidden />
                )
              }
            />
          ))}
        {paint && <DiffFileSize oldBytes={paint.oldBytes} newBytes={paint.newBytes} />}
        {paint && !paint.isBinary && !paint.isImage && (
          <DiffStat
            additions={paint.additions}
            deletions={paint.deletions}
            className="shrink-0 text-xs"
          />
        )}
        {blocks.length > 0 && (
          <span className="shrink-0 text-xs text-faint">
            {blocks.length} change{blocks.length === 1 ? '' : 's'}
          </span>
        )}
        {isWorkingCopy && (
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
        )}
        <OpenInEditorButton
          filePath={target.path}
          source="diff-panel"
          leading={<Separator orientation="vertical" className="mx-1 h-4" />}
        />
      </PaneHeader>

      <div className="relative flex min-h-0 flex-1">
        {findBar}
        {selectAllOverlay}
        <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {loadError ? (
            <DiffLoadError error={`Could not load the diff: ${loadError}`} onRetry={reload} />
          ) : paint ? (
            <DiffViewer
              diff={paint}
              scrollRef={scrollRef}
              search={search}
              expand={paintExpand}
              rows={flatRows ?? undefined}
              onLineContextMenu={(e, info) => openLineMenu(e, info, lineIsStaged(info))}
              hunkStage={hunkStage}
              hunkOfLine={hunkOfLine}
              flashChangeIndex={flashChangeIndex}
            />
          ) : loading ? (
            <div className="h-full" />
          ) : (
            <PaneEmpty
              icon={<Columns2 />}
              title="No diff to show"
              description="The change may already be staged or resolved."
            />
          )}
        </div>
        {paint && !loading && flatRows && (
          <DiffMinimap
            diff={paint}
            view={diffView}
            scrollRef={scrollRef}
            activeIndex={changeIndex}
            rows={flatRows}
          />
        )}
      </div>

      {lineMenu && (
        <ContextMenu
          x={lineMenu.x}
          y={lineMenu.y}
          onClose={() => setLineMenu(null)}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          {isWorkingCopy && !ignoreWhitespace && lineMenu.info.line.kind !== 'context' && (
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
                void copyToClipboard(lineMenu.selection, 'Copied');
              }}
            >
              <Copy /> Copy
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => {
              void copyToClipboard(lineMenu.info.line.content, 'Line copied');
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
