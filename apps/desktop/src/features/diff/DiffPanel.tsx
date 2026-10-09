import { type CommitFileInfo, canBlameWorkingCopy, commitInclusionState } from '@bayon/core';
import {
  Button,
  Checkbox,
  ContextMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Hint,
  PaneEmpty,
  PaneHeader,
  Separator,
  Stepper,
} from '@bayon/design-system';
import {
  Copy,
  Eraser,
  FileText,
  History,
  Minus,
  Plus,
  Space,
  TextSelect,
  UserRoundSearch,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { DiffStat } from '@/components/DiffStat';
import { OpenInEditorButton } from '@/components/OpenInEditorButton';
import { ipc } from '@/core/ipc';
import { landWorkingCopySelection } from '@/features/commit/useWorkingCopySelection';
import { openWithDefaultAction } from '@/features/file-actions/operations';
import { FileViewIdentity } from '@/features/file-view/FileViewIdentity';
import { diffViewContext } from '@/features/file-view/fileViewContext';
import { useRepo } from '@/features/repository/store';
import { type CenterDiffTarget, useUi } from '@/features/ui/store';
import { copyToClipboard, playSystemSound } from '@/shared/opFeedback';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';
import { useShortcuts } from '@/shared/useShortcuts';
import { CommitScopeToggle } from './CommitScopeToggle';
import { DiffFileSize } from './DiffFileSize';
import { DiffMinimap, scrollToFraction } from './DiffMinimap';
import { DiffOptionsToolbar } from './DiffOptionsToolbar';
import { DiffLoadError } from './DiffViewChrome';
import { DiffViewer, type HunkStage } from './DiffViewer';
import { useDiffSelectAll } from './diffCopy';
import { useDiffDocument } from './diffDocument';
import { assembleCommitPaint, assembleWorkingCopyPaint } from './diffPaint';
import { hasDiffReadingPosition } from './diffReadingPosition';
import { useDiffFind } from './diffSearch';
import { diffSelectionText } from './diffSelection';
import {
  commitEmbedSides,
  fileStepHints,
  workingCopyEmbedSides,
  wrapUnavailable,
} from './diffShared';
import {
  commitStepScope,
  fileStepSiblings,
  useFileStepOrder,
  WORKING_COPY_STEP,
} from './fileStepOrder';
import {
  applyOriginalHunkIndex,
  buildFlatDiff,
  changeBlocksFromRows,
  type ExpandChrome,
  originalHunkIndexes,
} from './flatDiff';
import { SubmoduleDiff } from './SubmoduleDiff';
import type { LineMenuInfo } from './VirtualDiff';

type CommitReading = {
  files: readonly { path: string; oldPath: string | null }[];
  onFile: (path: string) => void;
  onShowAll: () => void;
};

export function DiffPanel({
  target,
  commitReading,
}: {
  target?: CenterDiffTarget | null;
  commitReading?: CommitReading;
}) {
  if (!target) return null;
  return <DiffPanelBody target={target} commitReading={commitReading} />;
}

function DiffPanelBody({
  target,
  commitReading,
}: {
  target: CenterDiffTarget;
  commitReading?: CommitReading;
}) {
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const statusVersion = useRepo((s) => s.statusVersion);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const openFileHistory = useUi((s) => s.openFileHistory);
  const openBlame = useUi((s) => s.openBlame);
  const diffView = useUi((s) => s.diffView);
  const publishedOrder = useFileStepOrder();
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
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
  const submodules = useRepo((s) => s.submodules);
  const path = repo?.path ?? '';
  const viewContext = diffViewContext(path, 'diff', target);
  const readingKey = viewContext.readingKey;
  const isWorkingCopy = viewContext.purpose === 'working';
  const isRange = !!(target.fromOid && target.toOid);
  const statusFile = status?.files.find((f) => f.path === target.path);
  const fileIncluded = statusFile ? commitInclusionState([statusFile]) : false;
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
    lines,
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
      })
    : assembleCommitPaint(shown, lineCount, expandable, fullFileDiff, expand);
  const paint = paintSession?.diff ?? null;
  const paintExpand = paintSession?.expand ?? null;
  const paintOrigin = paintSession?.origin ?? null;
  const paintChrome: ExpandChrome = paintExpand
    ? { gaps: paintExpand.gaps, eof: paintExpand.eof }
    : null;
  const submoduleFile = isWorkingCopy && statusFile?.isSubmodule ? statusFile : null;
  const submoduleDiff = submoduleFile && paint?.path === submoduleFile.path ? paint : null;
  const flatRows =
    paint && !paint.isBinary && !paint.isImage && !submoduleFile
      ? buildFlatDiff(paint, diffView, paintChrome)
      : null;
  // Whole-file merge collapses hunks; map changed lines back to the pre-expand list.
  const stageSource = paintSession?.stageSource ?? (fullFileDiff ? original : null);
  const hunkOfLine = stageSource ? originalHunkIndexes(stageSource) : null;
  if (flatRows && hunkOfLine) applyOriginalHunkIndex(flatRows, hunkOfLine);
  const textDiff = paint && !paint.isBinary && !paint.isImage && !submoduleFile ? paint : null;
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
      ? status.files.filter((f) => f.staged || f.unstaged).map((f) => f.path)
      : [];
  const stepScope = isWorkingCopy
    ? WORKING_COPY_STEP
    : target.oid
      ? commitStepScope(target.oid)
      : null;
  const siblings = commitReading
    ? commitReading.files.map((file) => file.path)
    : fileStepSiblings(
        isWorkingCopy ? workingSiblings : commitFiles,
        publishedOrder,
        stepScope,
        target.path,
      );
  const fileIndex = siblings.indexOf(target.path);

  const goFile = (direction: 1 | -1) => {
    if (fileIndex < 0) return;
    const next = siblings[fileIndex + direction];
    if (!next) return;
    if (commitReading) {
      commitReading.onFile(next);
      return;
    }
    if (target.oid) {
      openCenterDiff({
        path: next,
        oid: target.oid,
        oldPath: commitFileList.find((f) => f.path === next)?.oldPath ?? null,
      });
    } else {
      landWorkingCopySelection(next);
      openCenterDiff({ path: next });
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
    if (entry && (entry.staged || entry.unstaged)) return;
    const next = status.files.find((f) => f.path !== target.path && (f.staged || f.unstaged));
    if (next) openCenterDiff({ path: next.path });
    else closeCenterDiff();
  }, [status, isWorkingCopy, target.path, openCenterDiff, closeCenterDiff]);

  const blocks = flatRows ? changeBlocksFromRows(flatRows) : [];

  const autoJumpKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!paint || loading) return;
    const key = `${path}|${target.path}|${target.oid ?? ''}|${target.staged ?? false}`;
    if (autoJumpKey.current === key) return;
    const el = scrollRef.current;
    if (!el) return;
    autoJumpKey.current = key;
    if (hasDiffReadingPosition(readingKey)) return;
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
    const staged = !!statusFile?.staged && !statusFile.unstaged;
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
    if (!paint) return !!statusFile?.staged && !statusFile.unstaged;
    const hunkIndex = paint.hunks.findIndex((hunk) => hunk.lines.includes(info.line));
    if (paintOrigin && hunkIndex >= 0) return paintOrigin[hunkIndex]?.staged ?? false;
    return !!statusFile?.staged && !statusFile.unstaged;
  };

  const hasFileStep = siblings.length > 1 && fileIndex >= 0;
  const hasChangeNav = blocks.length > 0;
  const whitespaceOnly = ignoreWhitespace && !paint && (isWorkingCopy ? !!statusFile : true);

  // Hold the island transparent until this commit has a diff, an error, or a
  // settled empty. Switching files keeps the previous paint, so the plate stays.
  if (loading && !paint && !loadError) return <div className="h-full" />;

  return (
    <section
      data-dock-ready
      className="flex h-full flex-col bg-transparent"
      aria-label={`Diff for ${target.path}`}
    >
      <PaneHeader className="flex-wrap">
        {target.oid &&
          !isRange &&
          hasFileStep &&
          !useRepo.getState().stashes.some((stash) => stash.oid === target.oid) && (
            <CommitScopeToggle
              all={false}
              onToggle={
                commitReading?.onShowAll ??
                (() => {
                  useUi.getState().setCommitDiffScope('all');
                  useUi.getState().openMultiDiff({ oid: target.oid!, path: target.path });
                })
              }
            />
          )}
        <DiffOptionsToolbar
          context={viewContext}
          wrapUnavailable={!!textDiff && wrapUnavailable(textDiff)}
        />
        <Separator orientation="vertical" className="mx-1 h-4" />
        <div role="group" aria-label="File tools" className="flex shrink-0 items-center gap-1">
          <Hint label="File history">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="File history"
              onClick={() => {
                if (commitReading) useUi.getState().closeMultiDiff();
                openFileHistory(target.path);
              }}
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
              onClick={() => {
                if (commitReading) useUi.getState().closeMultiDiff();
                openBlame(target.path, target.oid ?? null);
              }}
            >
              <UserRoundSearch className="size-3.5" />
            </Button>
          </Hint>
        </div>
        {/* Navigation pins to the right: a fixed edge so repeat clicks never lose the
            button. Change-nav sits left of the file stepper, so a file with no hunks
            only trims the left of this cluster, never the anchored steps. */}
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {hasChangeNav && (
            <Stepper
              noun="Change"
              axis="y"
              index={changeIndex}
              count={blocks.length}
              onStep={jumpChange}
              prevHint="Previous change (P)"
              nextHint="Next change (N)"
            />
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
      <PaneHeader className="flex-wrap">
        <FileViewIdentity
          path={target.path}
          mode={isWorkingCopy ? undefined : isRange ? 'Range' : 'Commit'}
          revision={
            isWorkingCopy
              ? undefined
              : isRange
                ? `${target.fromOid!.slice(0, 7)} → ${target.toOid!.slice(0, 7)}`
                : target.oid?.slice(0, 7)
          }
        />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {paint && !submoduleFile && (
            <DiffFileSize oldBytes={paint.oldBytes} newBytes={paint.newBytes} />
          )}
          {paint && !paint.isBinary && !paint.isImage && !submoduleFile && (
            <DiffStat
              additions={paint.additions}
              deletions={paint.deletions}
              className="shrink-0 text-xs"
            />
          )}
          {isWorkingCopy && (
            <Checkbox
              checked={fileIncluded}
              aria-label={
                fileIncluded === true
                  ? `Exclude ${target.path} from commit`
                  : `Include ${target.path} in commit`
              }
              onCheckedChange={() => {
                const included = fileIncluded === true;
                void runStage(
                  () =>
                    included
                      ? ipc.unstageFile(path, target.path)
                      : ipc.stageFile(path, target.path),
                  included ? 'Unstage' : 'Stage',
                );
              }}
            />
          )}
          <OpenInEditorButton
            filePath={target.path}
            source="diff-panel"
            leading={<Separator orientation="vertical" className="mx-1 h-4" />}
          />
        </div>
      </PaneHeader>

      <div className="relative flex min-h-0 flex-1">
        {findBar}
        {selectAllOverlay}
        <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {loadError ? (
            <DiffLoadError error={`Could not load the diff: ${loadError}`} onRetry={reload} />
          ) : submoduleFile ? (
            <SubmoduleDiff
              diff={submoduleDiff}
              pointerChanged={!!submoduleFile.submodulePointerChanged}
              hasChanges={!!submoduleFile.submoduleHasChanges}
              url={submodules.find((item) => item.path === submoduleFile.path)?.url ?? null}
              onOpen={() => {
                if (!path) return;
                void useRepo.getState().open(`${path}/${submoduleFile.path}`);
              }}
            />
          ) : paint ? (
            <DiffViewer
              context={viewContext}
              diff={paint}
              embedSides={
                isWorkingCopy
                  ? workingCopyEmbedSides(
                      paintOrigin,
                      sides?.unstaged.lines ?? null,
                      sides?.staged.lines ?? null,
                    )
                  : commitEmbedSides(lines)
              }
              scrollRef={scrollRef}
              search={search}
              expand={paintExpand}
              rows={flatRows ?? undefined}
              onLineContextMenu={(e, info) => openLineMenu(e, info, lineIsStaged(info))}
              hunkStage={hunkStage}
              flashChangeIndex={flashChangeIndex}
              onOpenBinary={
                isWorkingCopy
                  ? () => {
                      void openWithDefaultAction({
                        repoPath: path,
                        filePath: target.path,
                        source: 'diff-panel',
                      });
                    }
                  : undefined
              }
            />
          ) : loading ? (
            <div className="h-full" />
          ) : (
            <PaneEmpty
              icon={whitespaceOnly ? <Space /> : <FileText />}
              title={whitespaceOnly ? 'Only whitespace changes found' : 'No diff to show'}
              description={
                whitespaceOnly
                  ? isWorkingCopy && statusFile?.staged
                    ? 'These whitespace changes are staged and will be committed. Turn off Ignore whitespace to unstage them.'
                    : 'Line and hunk stage are off while whitespace is hidden.'
                  : 'The change may already be staged or resolved.'
              }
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
