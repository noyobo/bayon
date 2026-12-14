import {
  type CommitFileInfo,
  canBlameWorkingCopy,
  commitLineKey,
  commitSelectionState,
  fileCommitSelection,
  isOneSidedDiff,
  missingCommitSelection,
} from '@bayon/core';
import {
  Checkbox,
  ContextMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  PaneEmpty,
  PaneHeader,
  Stepper,
} from '@bayon/design-system';
import { Eraser, FileText, Minus, Plus, Space } from 'lucide-react';
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import { EMPTY_COMMIT_CHOICES, useCommitSelection } from '@/features/commit/selection-store';
import { landWorkingCopySelection } from '@/features/commit/useWorkingCopySelection';
import { useDiffView } from '@/features/diff/layout/useDiffView';
import { openWithDefaultAction } from '@/features/file-actions/operations';
import { FileViewHeader } from '@/features/file-view/FileViewHeader';
import { diffViewContext } from '@/features/file-view/fileViewContext';
import { useRepo } from '@/features/repository/store';
import { type CenterDiffTarget, useUi } from '@/features/ui/store';
import { playSystemSound } from '@/shared/opFeedback';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';
import { useShortcuts } from '@/shared/useShortcuts';
import { CommitScopeToggle } from './CommitScopeToggle';
import { DiffFileMetadata } from './DiffFileSize';
import { DiffLineCopyItems } from './DiffLineCopyItems';
import { DiffMinimap, scrollToFraction } from './DiffMinimap';
import { DiffOptionsToolbar } from './DiffOptionsToolbar';
import { DiffLoadError, DiffLoading } from './DiffViewChrome';
import { DiffViewer, type HunkStage } from './DiffViewer';
import { diffPerfSubject, useDiffFrameProbe } from './diffPerf';
import { useDiffDocument } from './document/diffDocument';
import { assembleCommitPaint, assembleWorkingCopyPaint } from './document/diffPaint';
import { useDiffSelectAll } from './interaction/diffCopy';
import { diffLineLocation } from './interaction/diffLineLocation';
import { hasDiffReadingPosition } from './interaction/diffReadingPosition';
import { useDiffFind } from './interaction/diffSearch';
import { diffSelectionText } from './interaction/diffSelection';
import {
  commitStepScope,
  fileStepSiblings,
  useFileStepOrder,
  WORKING_COPY_STEP,
} from './interaction/fileStepOrder';
import {
  applyOriginalHunkIndex,
  buildFlatDiff,
  changeBlocksFromRows,
  type ExpandChrome,
  originalHunkIndexes,
} from './model/flatDiff';
import { diffGutterDigits } from './render/diffRow';
import {
  commitEmbedSides,
  fileStepHints,
  workingCopyEmbedSides,
  wrapUnavailable,
} from './render/diffShared';
import type { LineMenuInfo } from './render/VirtualDiff';
import { SubmoduleDiff } from './SubmoduleDiff';

const StableDiffViewer = memo(DiffViewer);
const StableDiffMinimap = memo(DiffMinimap);

export function DiffPanel({ target }: { target?: CenterDiffTarget | null }) {
  if (!target) return null;
  return <DiffPanelBody target={target} />;
}

function DiffPanelBody({ target }: { target: CenterDiffTarget }) {
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const statusVersion = useRepo((s) => s.statusVersion);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const publishedOrder = useFileStepOrder();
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
    location: string | null;
    staged: boolean;
  } | null>(null);
  useKeepSelection(lineMenu?.ranges ?? null);
  const submodules = useRepo((s) => s.submodules);
  const path = repo?.path ?? '';
  const viewContext = useMemo(() => diffViewContext(path, 'diff', target), [path, target]);
  const readingKey = viewContext.readingKey;
  useDiffFrameProbe(readingKey, target.path);
  const isWorkingCopy = viewContext.purpose === 'working';
  const ignoreWhitespace = useUi((s) =>
    isWorkingCopy ? s.ignoreWhitespaceWorking : s.ignoreWhitespace,
  );
  const isRange = !!(target.fromOid && target.toOid);
  const statusFile = status?.files.find((f) => f.path === target.path);
  const selectionBusy = useCommitSelection((s) => s.busyRepo === path);
  const choices = useCommitSelection((s) => s.repos[path] ?? EMPTY_COMMIT_CHOICES);
  const commitMode = useCommitSelection((s) => s.modes[path] ?? 'all');
  const fileChoice = fileCommitSelection(choices, target.path, missingCommitSelection(commitMode));
  const fileIncluded = commitSelectionState(fileChoice);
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
    workingSelection: isWorkingCopy,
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
    actionsReady,
    error: loadError,
    reload,
  } = doc;
  const paintTarget = doc.paintTarget ?? target;
  const waitingForRange =
    isRange && (paintTarget.fromOid !== target.fromOid || paintTarget.toOid !== target.toOid);
  const paintContext = useMemo(
    () => diffViewContext(path, 'diff', paintTarget),
    [path, paintTarget],
  );
  useEffect(() => {
    if (!actionsReady || ignoreWhitespace) setLineMenu(null);
  }, [actionsReady, ignoreWhitespace]);
  const paintSession = useMemo(
    () =>
      isWorkingCopy
        ? assembleWorkingCopyPaint({
            shown,
            sides,
            expand,
            expandable,
            lineCount,
            wholeFile: fullFileDiff,
          })
        : assembleCommitPaint(shown, lineCount, expandable, fullFileDiff, expand),
    [isWorkingCopy, shown, sides, expand, expandable, lineCount, fullFileDiff],
  );
  const paint = waitingForRange ? null : (paintSession?.diff ?? null);
  const diffView = useDiffView(scrollRef, paint);
  const paintExpand = paintSession?.expand ?? null;
  const paintChrome: ExpandChrome = useMemo(
    () => (paintExpand ? { gaps: paintExpand.gaps, eof: paintExpand.eof } : null),
    [paintExpand?.gaps, paintExpand?.eof],
  );
  const submoduleFile = isWorkingCopy && statusFile?.isSubmodule ? statusFile : null;
  const submoduleDiff = submoduleFile && paint?.path === submoduleFile.path ? paint : null;
  const rowsStarted = performance.now();
  const flatRows = useMemo(
    () =>
      paint && !paint.isBinary && !paint.isImage && !submoduleFile
        ? buildFlatDiff(paint, diffView, paintChrome)
        : null,
    [paint, diffView, paintChrome, submoduleFile],
  );
  // Whole-file merge collapses hunks; map changed lines back to the pre-expand list.
  const stageSource = isWorkingCopy
    ? original
    : (paintSession?.stageSource ?? (fullFileDiff ? original : null));
  const hunkOfLine = stageSource ? originalHunkIndexes(stageSource) : null;
  if (flatRows && hunkOfLine) applyOriginalHunkIndex(flatRows, hunkOfLine);
  const rowsMs = performance.now() - rowsStarted;
  useEffect(() => {
    if (!paint || !flatRows) return;
    void logger.perf('diff.rows', {
      ...diffPerfSubject(paintContext.readingKey, paint.path),
      viewMode: diffView,
      wholeFile: fullFileDiff,
      rows: flatRows.length,
      duration_ms: Math.round(rowsMs * 100) / 100,
    });
    // Sample content/view changes, not every selection or hover render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paint, paintContext.readingKey, diffView, fullFileDiff]);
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
      setCommitFileList([]);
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
  const siblings = fileStepSiblings(
    isWorkingCopy ? workingSiblings : commitFiles,
    publishedOrder,
    stepScope,
    target.path,
  );
  const fileIndex = siblings.indexOf(target.path);

  const goFile = (direction: 1 | -1) => {
    if (fileIndex < 0 || waitingForRange) return;
    const next = siblings[fileIndex + direction];
    if (!next) return;
    if (target.oid) {
      openCenterDiff({
        path: next,
        oid: target.oid,
        oldPath: commitFileList.find((f) => f.path === next)?.oldPath ?? null,
      });
    } else if (isRange) {
      openCenterDiff({
        path: next,
        fromOid: target.fromOid,
        toOid: target.toOid,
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

  const blocks = useMemo(() => (flatRows ? changeBlocksFromRows(flatRows) : []), [flatRows]);

  const autoJumpKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!paint || !actionsReady) return;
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
  }, [shown, actionsReady, blocks]);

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
      location: diffLineLocation(event, info, paint),
      staged,
    });
  };

  useEffect(() => {
    if (isWorkingCopy && actionsReady && !ignoreWhitespace && original) {
      useCommitSelection.getState().reconcile(path, original);
    }
  }, [isWorkingCopy, actionsReady, ignoreWhitespace, original, path]);

  const lineSelected = (key: string) =>
    fileChoice.kind === 'all' ||
    (fileChoice.kind === 'partial' && fileChoice.selectedLines.includes(key));
  const hunkKeys = (index: number) =>
    original?.hunks[index]?.lines.filter((line) => line.kind !== 'context').map(commitLineKey) ??
    [];
  const hunkStage: HunkStage | undefined =
    !isWorkingCopy ||
    !!ignoreWhitespace ||
    selectionBusy ||
    !actionsReady ||
    !original ||
    original.isBinary ||
    original.isImage ||
    original.status === 'renamed' ||
    statusFile?.origPath ||
    statusFile?.isSubmodule
      ? undefined
      : {
          isStaged: (index) => hunkKeys(index).length > 0 && hunkKeys(index).every(lineSelected),
          isPartial: (index) =>
            hunkKeys(index).some(lineSelected) && !hunkKeys(index).every(lineSelected),
          isLineSelected: (line) => lineSelected(commitLineKey(line)),
          onLineToggle: (line) => {
            useCommitSelection.getState().toggleLines(path, original, [commitLineKey(line)]);
          },
          onToggle: (index) => {
            useCommitSelection.getState().toggleLines(path, original, hunkKeys(index));
          },
        };

  const lineIsStaged = (info: LineMenuInfo) => lineSelected(commitLineKey(info.line));
  const lineMenuHandler = useRef<(event: React.MouseEvent, info: LineMenuInfo) => void>(() => {});
  lineMenuHandler.current = (event, info) => {
    if (!actionsReady) return;
    openLineMenu(event, info, lineIsStaged(info));
  };
  const onLineContextMenu = useCallback(
    (event: React.MouseEvent, info: LineMenuInfo) => lineMenuHandler.current(event, info),
    [],
  );
  const embedSides = useMemo(
    () =>
      isWorkingCopy && sides
        ? workingCopyEmbedSides(
            paintSession?.origin ?? null,
            sides.unstaged.lines,
            sides.staged.lines,
          )
        : commitEmbedSides(lines),
    [isWorkingCopy, sides?.unstaged.lines, sides?.staged.lines, paintSession?.origin, lines],
  );

  const hasFileStep = !waitingForRange && siblings.length > 1 && fileIndex >= 0;
  const hasChangeNav = blocks.length > 0;
  const whitespaceOnly = ignoreWhitespace && !paint && (isWorkingCopy ? !!statusFile : true);

  // Hold the island transparent until this commit has a diff, an error, or a
  // settled empty. Switching files keeps the previous paint, so the plate stays.
  if (!waitingForRange && loading && !paint && !loadError) return <div className="h-full" />;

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
              onToggle={() => {
                useUi.getState().setCommitDiffScope('all');
                useUi.getState().openMultiDiff({ oid: target.oid!, path: target.path });
              }}
            />
          )}
        <DiffOptionsToolbar
          context={viewContext}
          wrapUnavailable={!!textDiff && wrapUnavailable(textDiff)}
          wordDiffUnavailable={isOneSidedDiff(textDiff)}
        />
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
      <FileViewHeader
        path={target.path}
        mode={isWorkingCopy ? undefined : isRange ? 'Range' : 'Commit'}
        oid={target.oid ?? target.toOid}
        canBlame={canBlame}
        revision={
          isWorkingCopy
            ? undefined
            : isRange
              ? `${target.fromOid!.slice(0, 7)} → ${target.toOid!.slice(0, 7)}`
              : target.oid?.slice(0, 7)
        }
        metadata={<DiffFileMetadata diff={submoduleFile ? null : paint} />}
        inclusion={
          <Fragment>
            {isWorkingCopy && (
              <Checkbox
                checked={fileIncluded}
                disabled={selectionBusy}
                aria-label={
                  fileIncluded === true
                    ? `Exclude ${target.path} from commit`
                    : `Include ${target.path} in commit`
                }
                onCheckedChange={() => {
                  const included = fileIncluded === true;
                  useCommitSelection.getState().setFiles(path, [target.path], !included);
                }}
              />
            )}
          </Fragment>
        }
      />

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
            <StableDiffViewer
              view={diffView}
              context={paintContext}
              diff={paint}
              gutterDigitsHint={diffGutterDigits(original, lineCount ?? 0)}
              embedSides={embedSides}
              scrollRef={scrollRef}
              search={search}
              expand={paintExpand}
              rows={flatRows ?? undefined}
              onLineContextMenu={onLineContextMenu}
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
          ) : waitingForRange ? (
            <DiffLoading />
          ) : loading ? (
            <div className="h-full" />
          ) : isRange && target.oldPath ? (
            <PaneEmpty
              icon={<FileText />}
              title="File renamed"
              description={`${target.oldPath} → ${target.path}`}
            />
          ) : (
            <PaneEmpty
              icon={whitespaceOnly ? <Space /> : <FileText />}
              title={whitespaceOnly ? 'Only whitespace changes found' : 'No diff to show'}
              description={
                whitespaceOnly
                  ? isWorkingCopy && fileIncluded === true
                    ? 'Whitespace changes are selected for this commit. Turn off Ignore whitespace to inspect them.'
                    : 'Line and hunk selection is off while whitespace is hidden.'
                  : 'The change may already be staged or resolved.'
              }
            />
          )}
        </div>
        {/* Keep the overview mounted with the retained paint during refresh so
            staging does not change the viewport width or scrollbar ownership. */}
        {paint && flatRows && (
          <StableDiffMinimap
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
          {isWorkingCopy && ignoreWhitespace && actionsReady && (
            <DropdownMenuItem onClick={() => useUi.getState().setIgnoreWhitespaceWorking(false)}>
              <Space /> Show whitespace to select lines
            </DropdownMenuItem>
          )}
          {isWorkingCopy &&
            !ignoreWhitespace &&
            actionsReady &&
            !selectionBusy &&
            !!hunkStage &&
            lineMenu.info.line.kind !== 'context' && (
              <Fragment>
                <DropdownMenuItem
                  onClick={() => {
                    if (original)
                      useCommitSelection
                        .getState()
                        .toggleLines(
                          path,
                          original,
                          [commitLineKey(lineMenu.info.line)],
                          !lineIsStaged(lineMenu.info),
                        );
                  }}
                >
                  {lineIsStaged(lineMenu.info) ? <Minus /> : <Plus />}
                  {lineIsStaged(lineMenu.info)
                    ? 'Exclude this line from commit'
                    : 'Include this line in commit'}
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
                            ipc.discardCommitLine(
                              path,
                              target.path,
                              info.line.kind,
                              (info.line.kind === 'addition'
                                ? info.line.newLineNo
                                : info.line.oldLineNo) ?? 0,
                              commitLineKey(info.line),
                            ),
                          'Discard line',
                        );
                    });
                  }}
                >
                  <Eraser /> Discard this line…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </Fragment>
            )}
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
