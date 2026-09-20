import type { FileStatus } from '@bayon/core';
import {
  aiCapabilities,
  amendHasWork,
  buildStagedReviewSignature,
  canBlameWorkingCopy,
  commitButtonHint,
  commitInclusionState,
  filterFiles,
  gitignoreFileMenu,
  hashText,
  joinCommitMessage,
  PROJECT_REVIEW_FILE,
  sortFilesByPath,
  splitCommitMessage,
  truncateMiddle,
  undoLocalCommitTarget,
} from '@bayon/core';
import {
  Button,
  Checkbox,
  ContextMenu,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  dismissHints,
  EditableShell,
  Hint,
  Logo,
  PaneEmpty,
  SearchInput,
  Spinner,
  Textarea,
} from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  Ban,
  CircleCheck,
  Eraser,
  FileText,
  FileX,
  FolderGit2,
  FolderX,
  GitCommitHorizontal,
  Maximize2,
  MessageCircleCheck,
  MessageCirclePlus,
  MessageCircleReply,
  Search,
  SearchCheck,
  Undo2,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { FILE_ROW_STRIDE, FileListRow, fileRowActionClass } from '@/components/FileListRow';
import { FileMenuLabel } from '@/components/FileMenuLabel';
import { PathTipLabel, pathTipClassName } from '@/components/FilePathLabel';
import { RelativeTime } from '@/components/RelativeTime';
import { commitShortcut } from './commitShortcut';
import { openCommitBox, undoLastLocalCommit } from './openCommitBox';

export { commitShortcut };

import {
  FileTree,
  type FileTreeFold,
  FileTreeFoldButton,
  type FileTreeFolder,
  type FileTreeFoldState,
  INITIAL_FOLD,
  nextFold,
  treeIndent,
} from '@/components/FileTree';
import { StageIcon } from '@/components/StageButton';
import { StickyListHeader, stickyListScrollPt } from '@/components/StickyListHeader';
import { ipc } from '@/core/ipc';
import { AiResultDialog } from '@/features/ai/AiResultDialog';
import { AiText } from '@/features/ai/AiText';
import { getAiProvider, useAiReady } from '@/features/ai/client';
import { useAiWork } from '@/features/ai/store';
import { FileActionsMenu } from '@/features/file-actions/FileActionsMenu';
import { useGraph } from '@/features/graph/store';
import { InspectorFileListTools } from '@/features/inspector/InspectorFileListTools';
import { confirmDiscardAllChanges } from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { ensureRepoProfile } from '@/features/settings/profiles';
import { useSettings } from '@/features/settings/store';
import {
  type FileViewFollowMode,
  fileViewFollowMode,
  useFileViewFollow,
} from '@/features/ui/fileViewFollow';
import { firstFileOpenDecision } from '@/features/ui/firstFileOpen';
import { focusRequests, useUi } from '@/features/ui/store';
import { playSystemSound } from '@/shared/opFeedback';
import { trashLabel } from '@/shared/utils';
import { useCommitDraft } from './store';
import { WorkingCopyOpBanner } from './WorkingCopyOpBanner';

function FileRow({
  file,
  checked,
  selected,
  onClick,
  onPrimary,
  onContextMenu,
  indent,
  treeMode,
}: {
  file: FileStatus;
  checked: boolean | 'indeterminate';
  selected: boolean;
  onClick: (file: FileStatus, event: React.MouseEvent) => void;
  onPrimary: (file: FileStatus) => void;
  onContextMenu?: (event: React.MouseEvent, file: FileStatus) => void;
  indent?: number;
  treeMode?: boolean;
}) {
  const row = (
    <FileListRow
      path={file.path}
      kind={file.unstaged ?? file.staged}
      showDir={!treeMode}
      role="button"
      aria-label={file.path}
      data-selected-file-row={selected || undefined}
      className={cn('group', selected ? 'bg-primary/10' : 'hover:bg-surface-raised')}
      style={indent !== undefined ? { paddingLeft: indent } : undefined}
      onClick={(e) => onClick(file, e)}
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, file) : undefined}
      extra={
        file.isSubmodule ? (
          <Hint
            label={
              file.submodulePointerChanged && file.submoduleHasChanges
                ? 'Submodule: commit pointer changed and has uncommitted changes inside'
                : file.submodulePointerChanged
                  ? 'Submodule: commit pointer changed'
                  : file.submoduleHasChanges
                    ? 'Submodule: has uncommitted changes inside'
                    : 'Submodule'
            }
            side="top"
          >
            <FolderGit2
              className={cn(
                'size-3.5 shrink-0',
                file.submoduleHasChanges ? 'text-warning' : 'text-info',
              )}
            />
          </Hint>
        ) : null
      }
      leading={
        <Checkbox
          checked={checked}
          aria-label={
            checked === true ? `Exclude ${file.path} from commit` : `Include ${file.path} in commit`
          }
          className="size-3.5"
          onCheckedChange={() => onPrimary(file)}
          onClick={(e) => e.stopPropagation()}
        />
      }
    />
  );
  if (treeMode) return row;
  // Hint's default inline-flex sizes to content — pass w-full/min-w-0 or
  // FilePathLabel measures an unconstrained width and never ellipsizes (#86).
  return (
    <Hint
      label={<PathTipLabel path={file.path} kind={file.unstaged ?? file.staged} />}
      side="right"
      align="start"
      className={pathTipClassName}
      triggerClassName="min-w-0 w-full"
    >
      {row}
    </Hint>
  );
}

const fileStatusPath = (file: FileStatus) => file.path;

const COMMIT_BOX_MIN = 72;
const COMMIT_BOX_AUTO_MAX = 260;
const COMMIT_BOX_MAX = 600;

const REVIEW_WAIT_MESSAGES = [
  'Reading your selected changes…',
  'Thinking through edge cases…',
  'Hunting for bugs…',
  'Checking your conventions…',
  'Looking for missing tests…',
  'Polishing the feedback…',
];

function VirtualFileList({
  files,
  scrollRef,
  renderRow,
}: {
  files: FileStatus[];
  scrollRef: React.RefObject<HTMLDivElement>;
  renderRow: (file: FileStatus) => React.ReactNode;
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
    count: files.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => FILE_ROW_STRIDE,
    getItemKey: (index) => files[index].path,
    overscan: 12,
    scrollMargin,
  });
  const sizeSignature = files.length;
  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, sizeSignature]);
  return (
    <div ref={listRef} className="relative" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          className="absolute left-0 w-full min-w-0"
          style={{
            top: 0,
            height: item.size,
            transform: `translateY(${Math.round(item.start - scrollMargin)}px)`,
          }}
        >
          {renderRow(files[item.index])}
        </div>
      ))}
    </div>
  );
}

export function WorkingCopyPanel() {
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const conflicts = useRepo((s) => s.conflicts);
  const remotes = useRepo((s) => s.remotes);
  const unpushedOids = useRepo((s) => s.unpushedOids);
  const busy = useRepo((s) => s.busy);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const reloadGraph = useGraph((s) => s.reload);
  const headCommit = useGraph((s) => s.commits.find((c) => c.isHead) ?? s.commits[0] ?? null);
  const undoParent = undoLocalCommitTarget(
    headCommit?.isHead ? headCommit.oid : null,
    headCommit?.isHead ? headCommit.parents[0] : null,
    unpushedOids,
  );
  const selectedFile = useUi((s) => s.selectedFile);
  const selectFile = useUi((s) => s.selectFile);
  const openCenterDiff = useUi((s) => s.openCenterDiff);
  const openEditor = useUi((s) => s.openEditor);
  const openConflict = useUi((s) => s.openConflict);
  const fileTree = useUi((s) => s.fileTree);
  const externalEditor = useSettings((s) => s.externalEditor);
  const showCommitBox = useSettings((s) => s.showCommitBox);
  const path = repo?.path ?? '';
  const sequencerInProgress = repo?.state === 'cherrypick' || repo?.state === 'revert';
  const message = useCommitDraft((s) => (path ? (s.drafts[path] ?? '') : ''));
  const amend = useCommitDraft((s) => !!path && s.amendFor === path);
  const setMessage = (text: string) => useCommitDraft.getState().setDraft(path, text);
  const { summary, body } = splitCommitMessage(message);
  const setSummary = (text: string) => setMessage(joinCommitMessage(text, body));
  const setBody = (text: string) => setMessage(joinCommitMessage(summary, text));
  const summaryRef = useRef<HTMLInputElement>(null);
  const [fold, setFold] = useState<FileTreeFold>(INITIAL_FOLD);
  const [foldState, setFoldState] = useState<FileTreeFoldState | null>(null);
  const commitBoxHeight = useUi((s) => s.commitBoxHeight);
  const commitSummaryFocusSeq = useUi((s) => s.commitSummaryFocusSeq);
  const [resizing, setResizing] = useState(false);
  const [allowEmpty, setAllowEmpty] = useState(false);
  const startResize = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const el = messageRef.current;
    if (!el) return;
    const startY = event.clientY;
    const startHeight = el.getBoundingClientRect().height;
    setResizing(true);
    const onMove = (e: MouseEvent) => {
      const next = Math.round(
        Math.min(COMMIT_BOX_MAX, Math.max(COMMIT_BOX_MIN, startHeight + (startY - e.clientY))),
      );
      useUi.getState().setCommitBoxHeight(next);
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  const setAmend = (value: boolean) => {
    if (value) setAllowEmpty(false);
    useCommitDraft.getState().setAmend(path, value);
  };
  const setEmpty = (value: boolean) => {
    if (value) useCommitDraft.getState().setAmend(path, false);
    setAllowEmpty(value);
  };
  const cancelSpecialCommit = () => {
    setAmend(false);
    setAllowEmpty(false);
  };
  const [committing, setCommitting] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const aiReady = useAiReady();
  const aiRunRef = useRef(0);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [waitIndex, setWaitIndex] = useState(0);
  const [fileMenu, setFileMenu] = useState<{
    x: number;
    y: number;
    file: FileStatus;
  } | null>(null);
  const messageRef = useRef<HTMLTextAreaElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement>(null!);

  const applyBoxHeight = (el: HTMLTextAreaElement, fixed: number | null) => {
    if (fixed !== null) {
      el.style.height = `${fixed}px`;
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.max(COMMIT_BOX_MIN, Math.min(el.scrollHeight, COMMIT_BOX_AUTO_MAX))}px`;
  };
  const boxHeightRef = useRef(commitBoxHeight);
  boxHeightRef.current = commitBoxHeight;
  const attachMessageBox = (el: HTMLTextAreaElement | null) => {
    messageRef.current = el;
    if (el) applyBoxHeight(el, boxHeightRef.current);
  };
  useEffect(() => {
    const el = messageRef.current;
    if (el) applyBoxHeight(el, commitBoxHeight);
  }, [body, commitBoxHeight]);

  useEffect(() => {
    if (!path || useCommitDraft.getState().drafts[path]) return;
    let cancelled = false;
    void ipc
      .mergeMessage(path)
      .then((mergeMsg) => {
        if (cancelled || !mergeMsg) return;
        if (useCommitDraft.getState().drafts[path]) return;
        useCommitDraft.getState().setDraft(path, mergeMsg);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [path, status]);

  const files = status?.files ?? [];
  const conflictedPaths = new Set(conflicts);
  const [fileQuery, setFileQuery] = useState('');
  const fileFilterOpen = useUi((s) => s.fileFilterOpen);
  const fileFilterFocusSeq = useUi((s) => s.fileFilterFocusSeq);
  useEffect(() => {
    if (!fileFilterOpen) setFileQuery('');
  }, [fileFilterOpen]);
  const filtering = fileQuery.trim().length > 0;
  const allStaged = files.filter((f) => f.staged);
  const stagedFiles = sortFilesByPath(allStaged, fileStatusPath);
  const headMessage = headCommit ? joinCommitMessage(headCommit.summary, headCommit.body) : null;
  const amendReady = amendHasWork(message, headMessage, stagedFiles.length);
  const changedFiles = sortFilesByPath(
    filterFiles(files, fileStatusPath, fileQuery),
    fileStatusPath,
  );
  const selectableFiles = files.filter((file) => !conflictedPaths.has(file.path));
  const allChecked = commitInclusionState(selectableFiles);
  const allIncluded = allChecked === true;
  const stagedSignature = buildStagedReviewSignature(files);
  const review = useAiWork((s) => (path ? (s.reviews[path] ?? null) : null));
  const reviewBusy = useAiWork((s) => (path ? !!s.reviewBusy[path] : false));
  const showAi = aiReady || aiBusy || reviewBusy;
  const reviewCurrent = review !== null && review.stagedSignature === stagedSignature;

  useEffect(() => {
    if (path && review && review.stagedSignature !== stagedSignature) {
      useAiWork.getState().setReview(path, null);
    }
  }, [review, path, stagedSignature]);

  useEffect(() => {
    if (!reviewCurrent) setReviewExpanded(false);
  }, [reviewCurrent]);

  useEffect(() => {
    if (!reviewBusy) return;
    setWaitIndex(Math.floor(Math.random() * REVIEW_WAIT_MESSAGES.length));
    const timer = setInterval(() => setWaitIndex((i) => i + 1), 6000);
    return () => clearInterval(timer);
  }, [reviewBusy]);

  useEffect(() => {
    if (!reviewCurrent || !review) return;
    let cancelled = false;
    void ipc
      .stagedPatch(path)
      .then((patch) => {
        if (cancelled || useRepo.getState().repo?.path !== path) return;
        if (hashText(patch) !== review.patchHash) useAiWork.getState().setReview(path, null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [reviewCurrent, review, path, status]);

  useEffect(() => {
    setFileQuery('');
    setAllowEmpty(false);
  }, [path]);

  useEffect(() => {
    if (allowEmpty && files.length > 0) setAllowEmpty(false);
  }, [allowEmpty, files.length]);

  const followFileView = useFileViewFollow();
  const showDiff = (file: FileStatus, staged: boolean, mode: FileViewFollowMode = 'now') => {
    selectFile({ path: file.path, staged });
    followFileView(() => openCenterDiff({ path: file.path, staged }), mode);
  };

  const discardOne = async (file: string, staged = false) => {
    try {
      const clean = staged
        ? await ipc.discardStagedFile(path, file)
        : await ipc.discardFile(path, file);
      await refreshStatus();
      if (!clean) {
        toast.error(
          useRepo.getState().submodules.some((s) => s.path === file)
            ? `"${file}" is a submodule — open it as its own repository to discard the changes inside it.`
            : `Could not discard "${file}" — the change is still present.`,
        );
      } else {
        playSystemSound('item-deleted');
      }
    } catch (error) {
      toast.error(`Discard failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const run = async (op: () => Promise<unknown>, errorLabel: string) => {
    try {
      await op();
      await refreshStatus();
    } catch (error) {
      toast.error(`${errorLabel}: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const isFullyIncluded = (file: FileStatus) => commitInclusionState([file]) === true;
  const inclusionState = (file: FileStatus) => commitInclusionState([file]);
  const diffSide = (file: FileStatus) => isFullyIncluded(file);
  const ignoreMenu = fileMenu ? gitignoreFileMenu(fileMenu.file.path) : null;

  const toggleStage = (file: FileStatus) => {
    const included = isFullyIncluded(file);
    void run(
      () => (included ? ipc.unstageFile(path, file.path) : ipc.stageFile(path, file.path)),
      included ? 'Exclude failed' : 'Include failed',
    );
  };

  const openFileMenu = (event: React.MouseEvent, file: FileStatus) => {
    event.preventDefault();
    setFileMenu({ x: event.clientX, y: event.clientY, file });
  };

  const requestDiscard = (file: FileStatus) => {
    void confirmDialog({
      title: 'Confirm discard changes',
      description: `Changes can be restored by retrieving them from the ${trashLabel()}.`,
      path: file.path,
      confirmLabel: 'Discard changes',
      destructive: true,
    }).then((ok) => {
      if (ok) void discardOne(file.path, !!file.staged);
    });
  };

  const generateMessage = async () => {
    if (aiBusy) {
      aiRunRef.current += 1;
      setAiBusy(false);
      return;
    }
    if (!aiReady) return;
    if (stagedFiles.length === 0) {
      toast.info('Select some changes first');
      return;
    }
    const run = ++aiRunRef.current;
    const stillRunning = () => aiRunRef.current === run;
    setAiBusy(true);
    try {
      const patch = await ipc.stagedPatch(path);
      if (!stillRunning()) return;
      const generated = await aiCapabilities.generateCommitMessage(getAiProvider(), patch, {
        style: useSettings.getState().aiStyle.commit,
        branch: status?.branch ?? null,
      });
      if (!stillRunning()) return;
      setMessage(generated);
    } catch (error) {
      if (stillRunning()) {
        toast.error(
          `AI request failed: ${(error as { message?: string } | null)?.message ?? String(error)}`,
        );
      }
    } finally {
      if (stillRunning()) setAiBusy(false);
    }
  };

  const reviewStaged = async () => {
    if (!aiReady) return;
    if (stagedFiles.length === 0) {
      toast.info('Select some changes first');
      return;
    }
    const target = path;
    const signature = stagedSignature;
    const run = useAiWork.getState().startReview(target);
    const stillRunning = () => useAiWork.getState().isReviewRun(target, run);
    try {
      const patch = await ipc.stagedPatch(target);
      if (!stillRunning()) return;
      if (!patch.trim()) {
        toast.info('The selected changes have no reviewable text diff');
        return;
      }
      const projectInstructions = await ipc.readFile(target, PROJECT_REVIEW_FILE).catch((error) => {
        if (stillRunning() && (error as { code?: string } | null)?.code !== 'not_found') {
          toast.warning(
            `Could not read ${PROJECT_REVIEW_FILE} — reviewing without project conventions`,
          );
        }
        return '';
      });
      const text = await aiCapabilities.reviewStagedChanges(getAiProvider(), patch, {
        instructions: useSettings.getState().aiStyle.review.instructions,
        projectInstructions,
      });
      if (!stillRunning()) return;
      if (!text) {
        toast.error(
          'The AI provider returned an empty review — try again or check the model in Settings',
        );
        return;
      }
      const state = useRepo.getState();
      if (state.repo?.path !== target) return;
      if (buildStagedReviewSignature(state.status?.files ?? []) !== signature) {
        toast.info('The selected changes changed during the review — run it again');
        return;
      }
      useAiWork
        .getState()
        .setReview(target, { stagedSignature: signature, patchHash: hashText(patch), text });
    } catch (error) {
      if (stillRunning()) {
        toast.error(
          `AI request failed: ${(error as { message?: string } | null)?.message ?? String(error)}`,
        );
      }
    } finally {
      useAiWork.getState().endReview(target, run);
    }
  };

  const stopReview = () => {
    if (path) useAiWork.getState().stopReview(path);
  };

  const committingRef = useRef(false);

  const undoLastCommit = () => {
    if (
      !path ||
      !undoParent ||
      !headCommit?.isHead ||
      committingRef.current ||
      busy ||
      sequencerInProgress
    )
      return;
    void undoLastLocalCommit({
      path,
      parentOid: undoParent,
      summary: headCommit.summary,
      body: headCommit.body,
    });
  };

  const commit = async () => {
    if (sequencerInProgress) return;
    if (conflicts.length > 0) return;
    if (!summary.trim() && !amend) return;
    if (amend && !amendReady) return;
    if (!amend && !allowEmpty && stagedFiles.length === 0 && repo?.state !== 'merge') return;
    if (committingRef.current) return;
    committingRef.current = true;
    setCommitting(true);
    try {
      await ensureRepoProfile(path);
      if (amend) {
        await ipc.amend(path, message.trim() ? message.trim() : null);
        toast.success('Commit amended');
      } else {
        await ipc.commit(path, message.trim());
        toast.success(allowEmpty ? 'Created empty commit' : 'Committed');
      }
      setMessage('');
      setAmend(false);
      setAllowEmpty(false);
      useAiWork.getState().setReview(path, null);
      await refreshStatus();
      await reloadGraph(path);
    } catch (error) {
      toast.error(`Commit failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      committingRef.current = false;
      setCommitting(false);
    }
  };

  useEffect(() => {
    commitShortcut.current = () => void commit();
    return () => {
      commitShortcut.current = null;
    };
  });

  const onRowClick = (file: FileStatus) => {
    if (conflictedPaths.has(file.path)) openConflict(file.path);
    else showDiff(file, diffSide(file));
  };

  const moveFileSelection = (direction: 1 | -1) => {
    dismissHints();
    if (changedFiles.length === 0) return false;
    const current = useUi.getState().selectedFile;
    const index = current ? changedFiles.findIndex((file) => file.path === current.path) : -1;
    const nextIndex =
      index < 0 ? (direction === 1 ? 0 : changedFiles.length - 1) : index + direction;
    const next = changedFiles[nextIndex];
    if (!next) return false;
    if (conflictedPaths.has(next.path)) {
      selectFile({ path: next.path, staged: false });
    } else {
      showDiff(
        next,
        diffSide(next),
        fileViewFollowMode(Boolean(changedFiles[nextIndex + direction])),
      );
    }
    requestAnimationFrame(() => {
      listScrollRef.current
        ?.querySelector('[data-selected-file-row]')
        ?.scrollIntoView({ block: 'nearest' });
    });
    return true;
  };

  const inspectorFocusSeq = useUi((s) => s.inspectorFocusSeq);
  useEffect(() => {
    if (inspectorFocusSeq === focusRequests.inspectorConsumed) return;
    focusRequests.inspectorConsumed = inspectorFocusSeq;
    listScrollRef.current?.focus();
    if (!useUi.getState().selectedFile && changedFiles[0]) onRowClick(changedFiles[0]);
  }, [inspectorFocusSeq, changedFiles, onRowClick]);

  // Same contract as Commit details: firstFileOpenDecision owns the tip→dock handoff.
  const wantFirstFile = useRef(true);
  useEffect(() => {
    wantFirstFile.current = true;
  }, [path]);
  useEffect(() => {
    const decision = firstFileOpenDecision({
      armed: wantFirstFile.current,
      listingCount: status === null ? null : changedFiles.length,
      subjectOwns: useGraph.getState().selectedOid === null,
      dockEmpty: !useUi.getState().fileView,
      repoSettled: !useRepo.getState().provisional,
    });
    if (decision === 'wait') return;
    wantFirstFile.current = false;
    if (decision !== 'open') return;
    const first = changedFiles[0];
    if (first) showDiff(first, diffSide(first));
    // showDiff / diffSide are stable enough for this one-shot; listing them re-fires every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, changedFiles]);

  useEffect(() => {
    if (commitSummaryFocusSeq === focusRequests.commitSummaryConsumed) return;
    focusRequests.commitSummaryConsumed = commitSummaryFocusSeq;
    summaryRef.current?.focus();
  }, [commitSummaryFocusSeq]);

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      moveFileSelection(1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      moveFileSelection(-1);
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const current = useUi.getState().selectedFile;
    if (!current) return;
    const entry = changedFiles.find((file) => file.path === current.path);
    if (!entry) return;
    e.preventDefault();
    if (conflictedPaths.has(entry.path)) openConflict(entry.path);
    else if (e.key === 'Enter') showDiff(entry, diffSide(entry));
    else toggleStage(entry);
  };

  const renderFolderLeading = (folder: FileTreeFolder<FileStatus>) => {
    const selectable = selectableFiles.filter((file) => file.path.startsWith(`${folder.path}/`));
    const checked = commitInclusionState(selectable);
    const included = checked === true;
    return (
      <Checkbox
        checked={checked}
        disabled={selectable.length === 0}
        aria-label={
          included ? `Exclude ${folder.path} from commit` : `Include ${folder.path} in commit`
        }
        className="size-3.5"
        onCheckedChange={() =>
          void run(
            async () => {
              for (const file of selectable) {
                if (included) await ipc.unstageFile(path, file.path);
                else await ipc.stageFile(path, file.path);
              }
            },
            included ? 'Exclude folder failed' : 'Include folder failed',
          )
        }
        onClick={(event) => event.stopPropagation()}
      />
    );
  };

  const renderFile = (file: FileStatus, depth?: number) =>
    conflictedPaths.has(file.path) ? (
      <FileListRow
        key={file.path}
        as="button"
        path={file.path}
        kind="conflicted"
        data-selected-file-row={selectedFile?.path === file.path || undefined}
        className={cn(
          'group w-full text-left',
          selectedFile?.path === file.path ? 'bg-primary/10' : 'hover:bg-danger/10',
        )}
        style={fileTree && depth !== undefined ? { paddingLeft: treeIndent(depth) } : undefined}
        onClick={() => openConflict(file.path)}
        action={<span className={fileRowActionClass}>Resolve</span>}
        actionHint={
          <span className="flex flex-col gap-0.5">
            <span>Resolve</span>
            <PathTipLabel path={file.path} kind="conflicted" />
          </span>
        }
      />
    ) : (
      <FileRow
        key={file.path}
        file={file}
        checked={inclusionState(file)}
        selected={selectedFile?.path === file.path}
        treeMode={fileTree}
        indent={fileTree && depth !== undefined ? treeIndent(depth) : undefined}
        onClick={onRowClick}
        onPrimary={toggleStage}
        onContextMenu={openFileMenu}
      />
    );

  const countLabel = (shown: number, total: number) =>
    filtering ? (
      <span className="text-faint">
        {shown} <span className="font-normal normal-case tracking-normal">of {total}</span>
      </span>
    ) : (
      <span className="text-faint">{total}</span>
    );

  return (
    <div className="flex h-full flex-col">
      {status !== null && fileFilterOpen && (
        <div className="shrink-0 px-2 py-1.5">
          <SearchInput
            value={fileQuery}
            onChange={setFileQuery}
            onClose={() => useUi.getState().setFileFilterOpen(false)}
            focusSeq={fileFilterFocusSeq}
            placeholder="Filter changed files…"
          />
        </div>
      )}
      <div
        ref={listScrollRef}
        tabIndex={0}
        aria-label="Changed files"
        data-focus-ring
        onKeyDown={onListKeyDown}
        onFocus={(event) => {
          if (event.target !== event.currentTarget) return;
          const current = useUi.getState().selectedFile;
          const currentIsVisible =
            current && changedFiles.some((file) => file.path === current.path);
          if (!currentIsVisible) moveFileSelection(1);
        }}
        onPointerDown={() => listScrollRef.current?.focus({ preventScroll: true })}
        className={cn(
          'min-h-0 flex-1 overflow-y-auto px-2 pb-2 outline-none',
          stickyListScrollPt(),
        )}
      >
        {status === null ? (
          <PaneEmpty
            icon={<Spinner className="size-5" />}
            title="Loading changes"
            description="Reading the working tree…"
            className="!bg-transparent [&>svg]:hidden"
          />
        ) : files.length === 0 ? (
          <div className="flex min-h-full flex-col">
            <WorkingCopyOpBanner path={path} />
            <PaneEmpty
              icon={<CircleCheck />}
              title="Working tree clean"
              description="There are no changes to commit."
              className="!h-auto min-h-0 flex-1 !bg-transparent [&>svg]:hidden"
            />
          </div>
        ) : (
          <div>
            <StickyListHeader
              // pr-0: the action group is icon buttons, whose own padding is the edge gap.
              className="normal-case tracking-normal pr-0"
              action={
                files.length > 0 ? (
                  <span className="flex items-center">
                    <InspectorFileListTools />
                    {fileTree && (
                      <FileTreeFoldButton
                        state={foldState}
                        onFold={(mode) => setFold((current) => nextFold(current, mode))}
                      />
                    )}
                    <Hint label="Discard all changes">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Discard all changes"
                        className="text-muted hover:text-danger"
                        onClick={() => void confirmDiscardAllChanges(path)}
                      >
                        <Eraser className="size-3.5" />
                      </Button>
                    </Hint>
                  </span>
                ) : undefined
              }
            >
              <Checkbox
                checked={allChecked}
                disabled={selectableFiles.length === 0}
                aria-label={
                  allIncluded ? 'Exclude all files from commit' : 'Include all files in commit'
                }
                className="size-3.5"
                onCheckedChange={() =>
                  void run(
                    () => (allIncluded ? ipc.unstageAll(path) : ipc.stageAll(path)),
                    allIncluded ? 'Exclude all failed' : 'Include all failed',
                  )
                }
              />
              Changes {countLabel(changedFiles.length, files.length)}
              {!showCommitBox && (
                <Hint
                  label={
                    conflicts.length > 0 ? 'Resolve conflicts before committing' : 'Open commit box'
                  }
                >
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted"
                    aria-label="Open commit box"
                    disabled={conflicts.length > 0}
                    onClick={() => openCommitBox()}
                  >
                    <MessageCirclePlus className="size-3.5" />
                  </Button>
                </Hint>
              )}
            </StickyListHeader>
            <WorkingCopyOpBanner path={path} />
            {changedFiles.length === 0 ? (
              <p className="px-2 pb-2 text-xs text-faint">
                {filtering && files.length > 0
                  ? 'No changes match the filter.'
                  : 'Working tree clean.'}
              </p>
            ) : fileTree ? (
              <FileTree
                items={changedFiles}
                pathOf={fileStatusPath}
                renderFile={renderFile}
                renderFolderLeading={renderFolderLeading}
                fold={fold}
                onFoldState={setFoldState}
              />
            ) : (
              <VirtualFileList
                files={changedFiles}
                scrollRef={listScrollRef}
                renderRow={renderFile}
              />
            )}
          </div>
        )}
      </div>

      {fileMenu && ignoreMenu && (
        <ContextMenu x={fileMenu.x} y={fileMenu.y} onClose={() => setFileMenu(null)}>
          <Fragment>
            <FileMenuLabel path={fileMenu.file.path} />
            <FileActionsMenu
              repoPath={path}
              filePath={fileMenu.file.path}
              source="working-copy"
              externalEditor={externalEditor}
              remotes={remotes}
              headBranch={repo?.headBranch ?? null}
              blameDisabled={!canBlameWorkingCopy(fileMenu.file)}
              openExtra={
                <Fragment>
                  {fileMenu.file.isSubmodule && (
                    <DropdownMenuItem
                      onClick={() => {
                        const subPath = `${path}/${fileMenu.file.path}`;
                        useRepo.getState().open(subPath);
                      }}
                    >
                      <FolderGit2 /> Open submodule
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => openEditor(fileMenu.file.path)}>
                    <FileText /> Edit in app
                  </DropdownMenuItem>
                </Fragment>
              }
            />
            <DropdownMenuSeparator />
            {isFullyIncluded(fileMenu.file) ? (
              <DropdownMenuItem
                onClick={() =>
                  void run(() => ipc.unstageFile(path, fileMenu.file.path), 'Exclude failed')
                }
              >
                <StageIcon staged /> Exclude file from commit
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() =>
                  void run(() => ipc.stageFile(path, fileMenu.file.path), 'Include failed')
                }
              >
                <StageIcon staged={false} /> Include file in commit
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() =>
                useUi.getState().openDialog('createStash', { paths: [fileMenu.file.path] })
              }
            >
              <Archive /> Stash this file…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!ignoreMenu.enabled}
              onClick={() =>
                void run(() => ipc.appendGitignore(path, ignoreMenu.file.pattern), 'Ignore failed')
              }
            >
              <FileX /> {ignoreMenu.file.label}
            </DropdownMenuItem>
            {ignoreMenu.folders.length > 0 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={!ignoreMenu.enabled}>
                  <FolderX /> Ignore Folder (Add to .gitignore)
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent compact>
                  {ignoreMenu.folders.map((folder) => (
                    <DropdownMenuItem
                      key={folder.pattern}
                      className="font-mono"
                      aria-label={folder.label}
                      onClick={() =>
                        void run(() => ipc.appendGitignore(path, folder.pattern), 'Ignore failed')
                      }
                    >
                      {truncateMiddle(folder.label, 42)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            {ignoreMenu.extension && (
              <DropdownMenuItem
                onClick={() => {
                  const pattern = ignoreMenu.extension?.pattern;
                  if (pattern) void run(() => ipc.appendGitignore(path, pattern), 'Ignore failed');
                }}
              >
                <FileX /> {ignoreMenu.extension.label}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onClick={() => requestDiscard(fileMenu.file)}>
              <Eraser /> Discard changes…
            </DropdownMenuItem>
          </Fragment>
        </ContextMenu>
      )}

      {status !== null && undoParent && headCommit?.isHead && !amend && (
        <div className="flex shrink-0 items-center gap-2 border-t border-border-subtle bg-surface/40 px-2.5 py-1.5">
          <div
            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
            aria-hidden
          >
            <GitCommitHorizontal className="size-3" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-faint">
              Last commit
            </div>
            <div className="truncate text-xs font-medium text-foreground">{headCommit.summary}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
              <span className="font-mono tabular-nums text-faint">{headCommit.shortOid}</span>
              <span className="text-border-subtle" aria-hidden>
                ·
              </span>
              <RelativeTime time={headCommit.author.time} />
            </div>
          </div>
          <Hint
            label={
              busy || committing
                ? 'Undo is disabled while the repository is being updated'
                : 'Put this unpushed commit back into Changes'
            }
          >
            <Button
              variant="outline"
              size="sm"
              aria-label="Undo commit"
              disabled={
                !!busy ||
                committing ||
                sequencerInProgress ||
                repo?.state === 'merge' ||
                repo?.state === 'rebase'
              }
              onClick={undoLastCommit}
            >
              <Undo2 className="size-3" /> Undo
            </Button>
          </Hint>
        </div>
      )}

      {status === null ? null : showCommitBox ? (
        <div
          className="relative shrink-0 border-t border-border-subtle"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || (!amend && !allowEmpty)) return;
            event.preventDefault();
            cancelSpecialCommit();
          }}
        >
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize commit box"
            title="Drag to resize · double-click to reset"
            onMouseDown={startResize}
            onDoubleClick={() => useUi.getState().setCommitBoxHeight(null)}
            className={cn(
              'group/handle absolute -top-1 left-0 right-0 z-10 flex h-2 cursor-row-resize items-center justify-center',
            )}
          >
            <span
              className={cn(
                'h-0.5 w-10 rounded-full transition-colors',
                resizing ? 'bg-primary' : 'bg-transparent group-hover/handle:bg-primary/60',
              )}
            />
          </div>
          <div className="px-2.5 py-2">
            {reviewBusy && (
              <div className="mb-1.5 rounded-md border border-primary/30 bg-primary/5 text-xs leading-relaxed">
                <div className="flex items-center justify-between pl-2.5 pr-1 pt-1">
                  <span className="flex items-center gap-1.5 font-medium text-primary">
                    <SearchCheck className="size-3.5" /> AI review
                  </span>
                  <Hint label="Stop the review">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Stop the AI review"
                      onClick={stopReview}
                    >
                      <X className="size-3" />
                    </Button>
                  </Hint>
                </div>
                <div className="flex items-center gap-2 px-2.5 pb-2 pt-1 text-muted">
                  <Logo size={18} animated="loop" className="logo-draw-loop shrink-0" />
                  <span key={waitIndex} className="animate-fade-in">
                    {REVIEW_WAIT_MESSAGES[waitIndex % REVIEW_WAIT_MESSAGES.length]}
                  </span>
                </div>
              </div>
            )}
            {!reviewBusy && review && reviewCurrent && (
              <div className="mb-1.5 rounded-md border border-primary/30 bg-primary/5 text-xs leading-relaxed">
                <div className="flex items-center justify-between pl-2.5 pr-1 pt-1">
                  <span className="flex items-center gap-1.5 font-medium text-primary">
                    <SearchCheck className="size-3.5" /> AI review
                  </span>
                  <span className="flex items-center">
                    <Hint label="Open review in full view">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Open AI review in full view"
                        onClick={() => setReviewExpanded(true)}
                      >
                        <Maximize2 className="size-3" />
                      </Button>
                    </Hint>
                    <Hint label="Dismiss review">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Dismiss AI review"
                        onClick={() => useAiWork.getState().setReview(path, null)}
                      >
                        <X className="size-3" />
                      </Button>
                    </Hint>
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto px-2.5 pb-2 pt-1">
                  <AiText text={review.text} />
                </div>
              </div>
            )}
            <EditableShell className="focus-within:ring-2">
              <div className="relative flex items-center">
                <input
                  ref={summaryRef}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                      e.preventDefault();
                      messageRef.current?.focus();
                    }
                  }}
                  placeholder={amend ? 'New summary (leave empty to keep current)' : 'Summary'}
                  aria-label="Commit summary"
                  spellCheck
                  className={cn(
                    'h-7 min-w-0 flex-1 bg-transparent pl-2 text-sm font-medium text-foreground outline-none',
                    'placeholder:font-normal placeholder:text-faint',
                    summary.length > 50 ? 'pr-20' : 'pr-8',
                  )}
                />
                {summary.length > 50 && (
                  <span
                    className={cn(
                      'pointer-events-none absolute right-8 font-mono text-[10px] tabular-nums',
                      summary.length > 72 ? 'text-danger' : 'text-faint',
                    )}
                    title="Summary length (50 recommended, 72 max)"
                  >
                    {summary.length}/72
                  </span>
                )}
                {showAi && !allowEmpty && (
                  <Hint
                    label={
                      aiBusy
                        ? 'Stop generating'
                        : reviewBusy
                          ? 'Wait for the review to finish'
                          : stagedFiles.length === 0
                            ? 'Select some changes first'
                            : 'Generate message with AI'
                    }
                  >
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={
                        aiBusy
                          ? 'Stop generating the commit message'
                          : 'Generate commit message with AI'
                      }
                      className="absolute right-1"
                      disabled={reviewBusy || (!aiBusy && stagedFiles.length === 0)}
                      onClick={() => void generateMessage()}
                    >
                      {aiBusy ? (
                        <Logo size={14} animated="loop" className="logo-draw-loop" />
                      ) : (
                        <MessageCirclePlus className="size-3.5 text-primary" />
                      )}
                    </Button>
                  </Hint>
                )}
              </div>
              <div className="mx-2 h-px bg-border-subtle" />
              <Textarea
                ref={attachMessageBox}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && body.length === 0) {
                    e.preventDefault();
                    summaryRef.current?.focus();
                  }
                }}
                placeholder="Description — what changed and why  ·  ⌘⏎ to commit"
                aria-label="Commit description"
                className={cn(
                  'min-h-[52px] resize-none rounded-none border-0 bg-transparent px-2 py-1.5 text-xs leading-snug text-foreground shadow-none focus-visible:border-0 focus-visible:ring-0',
                  commitBoxHeight === null ? 'max-h-[260px]' : 'max-h-[600px] overflow-y-auto',
                )}
              />
            </EditableShell>
            <div className="mt-1.5 flex items-center gap-1.5">
              <div className="mr-auto flex min-w-0 items-center gap-2.5">
                <label className="flex cursor-pointer items-center gap-1 text-xs text-muted">
                  <Checkbox
                    checked={amend}
                    onCheckedChange={(v) => setAmend(v === true)}
                    disabled={allowEmpty}
                  />
                  <MessageCircleReply className="size-3" /> Amend
                </label>
                <label className="flex cursor-pointer items-center gap-1 text-xs text-muted">
                  <Checkbox
                    checked={allowEmpty}
                    onCheckedChange={(v) => setEmpty(v === true)}
                    disabled={amend || stagedFiles.length > 0 || repo?.state === 'merge'}
                  />
                  <MessageCirclePlus className="size-3" /> Empty
                </label>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {showAi && !allowEmpty && (
                  <Hint
                    label={
                      stagedFiles.length === 0
                        ? 'Select some changes first'
                        : reviewBusy || committing || aiBusy
                          ? 'Wait for the current AI task to finish'
                          : 'Review selected changes with AI before committing'
                    }
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={reviewBusy || committing || aiBusy || stagedFiles.length === 0}
                      onClick={() => void reviewStaged()}
                    >
                      {reviewBusy ? (
                        <Logo size={14} animated="loop" className="logo-draw-loop" />
                      ) : (
                        <SearchCheck className="size-3 text-primary" />
                      )}
                      Review
                    </Button>
                  </Hint>
                )}
                {(amend || allowEmpty) && (
                  <Hint label="Cancel">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Cancel"
                      onClick={cancelSpecialCommit}
                    >
                      <Ban className="size-3.5" />
                    </Button>
                  </Hint>
                )}
                <Hint
                  label={
                    sequencerInProgress
                      ? `Use Continue ${repo?.state === 'cherrypick' ? 'cherry-pick' : 'revert'} after resolving conflicts`
                      : commitButtonHint({
                          committing,
                          summary,
                          amend,
                          amendReady,
                          stagedCount: stagedFiles.length,
                          isMerge: repo?.state === 'merge',
                          allowEmpty,
                          hasConflicts: conflicts.length > 0,
                        })
                  }
                >
                  <Button
                    size="sm"
                    disabled={
                      conflicts.length > 0 ||
                      sequencerInProgress ||
                      committing ||
                      (!summary.trim() && !amend) ||
                      (stagedFiles.length === 0 &&
                        !amend &&
                        !allowEmpty &&
                        repo?.state !== 'merge') ||
                      (amend && !amendReady)
                    }
                    onClick={() => void commit()}
                  >
                    {committing ? (
                      <Spinner className="text-primary-foreground" />
                    ) : (
                      <MessageCircleCheck className="size-3.5" />
                    )}
                    {allowEmpty
                      ? 'Create empty commit'
                      : amend
                        ? `Amend commit ${stagedFiles.length} file${stagedFiles.length === 1 ? '' : 's'}`
                        : `Commit${stagedFiles.length > 0 ? ` ${stagedFiles.length} file${stagedFiles.length === 1 ? '' : 's'}` : ''}`}
                  </Button>
                </Hint>
              </div>
            </div>
          </div>
          {amend && headCommit?.isHead && (
            <div className="flex items-center gap-2 border-t border-border-subtle bg-surface/40 px-2.5 py-1.5">
              <div
                className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
                aria-hidden
              >
                <GitCommitHorizontal className="size-3" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-faint">
                  Amending
                </div>
                <div className="truncate text-xs font-medium text-foreground">
                  {headCommit.summary}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
                  <span className="font-mono tabular-nums text-faint">{headCommit.shortOid}</span>
                  <span className="text-border-subtle" aria-hidden>
                    ·
                  </span>
                  <RelativeTime time={headCommit.author.time} />
                </div>
              </div>
              {undoParent && (
                <Hint
                  label={
                    busy || committing
                      ? 'Undo is disabled while the repository is being updated'
                      : 'Put this unpushed commit back into Changes'
                  }
                >
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label="Undo commit"
                    disabled={
                      !!busy ||
                      committing ||
                      sequencerInProgress ||
                      repo?.state === 'merge' ||
                      repo?.state === 'rebase'
                    }
                    onClick={undoLastCommit}
                  >
                    <Undo2 className="size-3" /> Undo
                  </Button>
                </Hint>
              )}
            </div>
          )}
        </div>
      ) : null}

      <AiResultDialog
        open={reviewExpanded && !!review && reviewCurrent}
        onOpenChange={(open) => !open && setReviewExpanded(false)}
        title="AI review"
        icon={<SearchCheck className="size-4 text-primary" />}
        text={review?.text ?? ''}
      />
    </div>
  );
}
