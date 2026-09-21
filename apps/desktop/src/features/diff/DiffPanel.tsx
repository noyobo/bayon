import { type CommitFileInfo, canBlameWorkingCopy } from '@bayon/core';
import {
  Badge,
  Button,
  ContextMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Hint,
  Kbd,
  PaneEmpty,
  PaneHeader,
  Separator,
  ToggleButton,
} from '@bayon/design-system';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  WholeWord,
  WrapText,
  X,
} from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { FileLabel } from '@/components/FileMenuLabel';
import { PathTip } from '@/components/FilePathLabel';
import { StageButton } from '@/components/StageButton';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { type CenterDiffTarget, useUi } from '@/features/ui/store';
import { copyToClipboard, playSystemSound } from '@/shared/opFeedback';
import { captureSelectionRanges, useKeepSelection } from '@/shared/useKeepSelection';
import { useShortcuts } from '@/shared/useShortcuts';
import { DiffFileSize } from './DiffFileSize';
import { changeBlocks, DiffMinimap, scrollToFraction } from './DiffMinimap';
import { DiffViewer, type HunkStage } from './DiffViewer';
import { DiffIgnoreWhitespaceToggle, DiffViewToggle } from './DiffViewToggle';
import { useDiffSelectAll } from './diffCopy';
import { combineWorkingCopyDiffs, useDiffDocument } from './diffDocument';
import { useDiffFind } from './diffSearch';
import { diffSelectionText } from './diffSelection';
import { wrapUnavailable } from './diffShared';
import { combinedExpansionRows, type ExpansionKind } from './textDiffExpansion';
import type { LineMenuInfo } from './VirtualDiff';

function DiffSideBadge({
  tone,
  label,
  icon,
}: {
  tone: 'success' | 'info';
  label: string;
  icon: ReactNode;
}) {
  return (
    <Hint label={label}>
      <Badge tone={tone} aria-label={label} className="gap-0.5 px-1.5">
        {icon}
      </Badge>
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
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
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
    expand,
    expandable,
    lineCount,
    mixed,
    sides,
    loading,
    error: loadError,
    reload,
  } = doc;
  const mixedBodies =
    isWorkingCopy && sides
      ? {
          unstaged: fullFileDiff ? sides.unstaged.original : sides.unstaged.shown,
          staged: fullFileDiff ? sides.staged.original : sides.staged.shown,
        }
      : null;
  const combined =
    mixedBodies?.unstaged && mixedBodies.staged
      ? combineWorkingCopyDiffs(mixedBodies.unstaged, mixedBodies.staged)
      : null;
  const paint = combined?.diff ?? shown;
  const paintGaps =
    combined && mixedBodies?.unstaged && mixedBodies.staged && sides && !fullFileDiff
      ? combinedExpansionRows(
          mixedBodies.unstaged,
          mixedBodies.staged,
          sides.unstaged.lineCount,
          sides.staged.lineCount,
          combined.origin,
        )
      : undefined;
  const paintLineCount = !combined && expandable && !fullFileDiff ? lineCount : null;
  const canExpand = paintLineCount != null || paintGaps != null;
  const expandHunk = (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => {
    if (paintGaps == null || staged == null || !sides) {
      expand(hunkIndex, kind);
      return;
    }
    (staged ? sides.staged : sides.unstaged).expand(hunkIndex, kind);
  };
  const textDiff = paint && !paint.isBinary && !paint.isImage ? paint : null;
  const { findBar, search } = useDiffFind(textDiff, scrollRef, paintLineCount, paintGaps);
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
    if (hasOtherSide) openCenterDiff({ path: target.path, staged: !target.staged });
    else closeCenterDiff();
  }, [status, isWorkingCopy, target.path, target.staged, openCenterDiff, closeCenterDiff]);

  const blocks =
    paint && !paint.isBinary && !paint.isImage
      ? changeBlocks(paint, diffView, paintLineCount, paintGaps)
      : [];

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
    if (!isWorkingCopy || fullFileDiff || ignoreWhitespace) return undefined;
    if (combined) {
      return {
        isStaged: (hunkIndex) => combined.origin[hunkIndex]?.staged ?? false,
        onToggle: (hunkIndex) => {
          const origin = combined.origin[hunkIndex];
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
    if (combined && hunkIndex >= 0) return combined.origin[hunkIndex]?.staged ?? false;
    return target.staged ?? false;
  };

  return (
    <section className="flex h-full flex-col bg-transparent" aria-label={`Diff for ${target.path}`}>
      <PaneHeader>
        <DiffViewToggle />
        <DiffIgnoreWhitespaceToggle />
        <Hint label={wordDiff ? 'Word diff on' : 'Word diff off'}>
          <ToggleButton
            pressed={wordDiff}
            aria-label="Toggle word diff"
            onClick={() => setWordDiff(!wordDiff)}
          >
            <WholeWord className="size-3.5" />
          </ToggleButton>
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
          <ToggleButton
            pressed={wrapLines}
            aria-label="Toggle line wrapping"
            disabled={!!textDiff && wrapUnavailable(textDiff)}
            onClick={() => setWrapLines(!wrapLines)}
          >
            <WrapText className="size-3.5" />
          </ToggleButton>
        </Hint>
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
        <div className="ml-auto flex items-center gap-2">
          <Hint
            label={
              <span className="flex items-center gap-1">
                Back to graph <Kbd>Esc</Kbd>
              </span>
            }
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Close diff"
              onClick={closeCenterDiff}
            >
              <X className="size-4" />
            </Button>
          </Hint>
        </div>
      </PaneHeader>
      <PaneHeader>
        <PathTip path={target.path} side="left" triggerClassName="min-w-0 flex-1">
          <FileLabel path={target.path} className="select-none" />
        </PathTip>
        {isWorkingCopy &&
          (mixed ? (
            <Fragment>
              <DiffSideBadge
                tone="success"
                label="staged"
                icon={<CircleCheck className="size-3" aria-hidden />}
              />
              <DiffSideBadge
                tone="info"
                label="modified"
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
          <span className="shrink-0 tabular-nums text-xs">
            <span className="text-danger">−{paint.deletions}</span>{' '}
            <span className="text-success">+{paint.additions}</span>
          </span>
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
      </PaneHeader>

      <div className="relative flex min-h-0 flex-1">
        {findBar}
        {selectAllOverlay}
        <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          {loadError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
              <p className="max-w-md text-center text-sm text-danger [overflow-wrap:anywhere]">
                Could not load the diff: {loadError}
              </p>
              <Button variant="ghost" size="sm" onClick={reload}>
                Retry
              </Button>
            </div>
          ) : paint ? (
            <DiffViewer
              diff={paint}
              scrollRef={scrollRef}
              search={search}
              onExpand={canExpand ? expandHunk : undefined}
              newLineCount={paintLineCount}
              gaps={paintGaps}
              onLineContextMenu={(e, info) => openLineMenu(e, info, lineIsStaged(info))}
              hunkStage={hunkStage}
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
        {paint && !loading && (
          <DiffMinimap
            diff={paint}
            view={diffView}
            scrollRef={scrollRef}
            activeIndex={changeIndex}
            newLineCount={paintLineCount}
            gaps={paintGaps}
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
          {isWorkingCopy &&
            !fullFileDiff &&
            !ignoreWhitespace &&
            lineMenu.info.line.kind !== 'context' && (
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
