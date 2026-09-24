import type { FileChangeStatus, FileStatus } from '@bayon/core';
import {
  aiCapabilities,
  amendHasWork,
  buildStagedReviewSignature,
  canBlameWorkingCopy,
  commitButtonHint,
  commitInclusionState,
  filesInOpenGroups,
  filterFiles,
  gitignoreFileMenu,
  gitignoreFolderMenu,
  groupFilesByStatus,
  hashText,
  joinCommitMessage,
  listFilesByPath,
  mergeCommitMessage,
  mergeConflictPaths,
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
  ToggleButton,
} from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  Ban,
  Boxes,
  CheckCheck,
  CircleCheck,
  Eraser,
  FileText,
  FileX,
  FolderGit2,
  FolderX,
  Maximize2,
  MessageCircleCheck,
  MessageCirclePlus,
  MessageCircleReply,
  SearchCheck,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { FILE_ROW_STRIDE, FileListRow, fileRowActionClass } from '@/components/FileListRow';
import { FileMenuLabel } from '@/components/FileMenuLabel';
import { PathTip, PathTipLabel } from '@/components/FilePathLabel';
import {
  FileStatusGroups,
  groupOutlineKey,
  groupOutlineRows,
  useChangeGroupCollapse,
} from '@/components/FileStatusGroups';
import {
  FileTree,
  type FileTreeFold,
  FileTreeFoldButton,
  type FileTreeFolder,
  type FileTreeFoldState,
  type FileTreeHandle,
  fileHighlighted,
  INITIAL_FOLD,
  nextFold,
  treeIndent,
} from '@/components/FileTree';
import { ScrollView } from '@/components/ScrollView';
import { StageIcon } from '@/components/StageButton';
import { StickyListHeader, stickyListScrollPt } from '@/components/StickyListHeader';
import { ipc } from '@/core/ipc';
import { AiResultDialog } from '@/features/ai/AiResultDialog';
import { AiText } from '@/features/ai/AiText';
import { getAiProvider, useAiReady } from '@/features/ai/client';
import { useAiWork } from '@/features/ai/store';
import { FileActionsMenu } from '@/features/file-actions/FileActionsMenu';
import { fileMenuItemDisabled } from '@/features/file-actions/fileMenu';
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
import { consumeFocusRequest, useUi } from '@/features/ui/store';
import { playSystemSound } from '@/shared/opFeedback';
import { trashLabel } from '@/shared/utils';
import { commitShortcut } from './commitShortcut';
import { HeadCommitStrip } from './HeadCommitStrip';
import { openCommitBox, undoLastLocalCommit } from './openCommitBox';
import { useCommitDraft } from './store';
import { WorkingCopyOpBanner } from './WorkingCopyOpBanner';
import {
  applySideClick,
  discardRequests,
  menuSides,
  type SideRef,
  sameSide,
  selectAllSides,
  shiftSelectStep,
  sideClickMods,
} from './workingCopySelection';
import {
  sameWorkingCopySide,
  type WorkingCopySide,
  workingCopySides,
  workingCopySideView,
} from './workingCopySides';

export { commitShortcut };

function FileRow({
  file,
  checked,
  selected,
  edge,
  onClick,
  onPrimary,
  onContextMenu,
  indent,
  treeMode,
  resolved,
}: {
  file: FileStatus;
  checked: boolean | 'indeterminate';
  selected: boolean;
  /** Moving end of a Shift range. Scrolled into view ahead of the other selected rows. */
  edge?: boolean;
  /** Conflicted earlier in the in-progress operation; the resolution is staged. */
  resolved?: boolean;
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
      aria-label={
        file.staged && !file.unstaged
          ? `${file.path}, staged`
          : file.unstaged && !file.staged
            ? `${file.path}, unstaged`
            : file.path
      }
      data-selected-file-row={selected || undefined}
      data-selection-edge={edge || undefined}
      aria-selected={selected}
      className={cn('group', selected ? 'bg-list-selected' : 'hover:bg-list-hover')}
      style={indent !== undefined ? { paddingLeft: indent } : undefined}
      onClick={(e) => onClick(file, e)}
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, file) : undefined}
      extra={
        <>
          {resolved ? (
            <Hint label="Conflict resolved — the merged result is staged" side="top">
              <CheckCheck
                aria-label="Resolved conflict"
                className="size-3.5 shrink-0 text-success"
              />
            </Hint>
          ) : null}
          {file.isSubmodule ? (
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
          ) : null}
        </>
      }
      leading={
        <Checkbox
          checked={checked}
          aria-label={
            checked === true ? `Exclude ${file.path} from commit` : `Include ${file.path} in commit`
          }
          onCheckedChange={() => onPrimary(file)}
          onClick={(e) => e.stopPropagation()}
        />
      }
    />
  );
  if (treeMode) return row;
  // PathTip defaults w-full/min-w-0 so FilePathLabel can ellipsize (#86).
  return (
    <PathTip path={file.path} kind={file.unstaged ?? file.staged}>
      {row}
    </PathTip>
  );
}

const fileStatusPath = (file: FileStatus) => file.path;

/** Fold a working-copy kind into one of the four change buckets the grouped list
 * knows, so untracked/typechange/conflicted files are not silently dropped. */
const CHANGE_BUCKET: Record<string, FileChangeStatus> = {
  new: 'new',
  untracked: 'new',
  modified: 'modified',
  typechange: 'modified',
  conflicted: 'modified',
  deleted: 'deleted',
  renamed: 'renamed',
};
const fileBucket = (file: FileStatus): FileChangeStatus =>
  CHANGE_BUCKET[file.unstaged ?? file.staged ?? 'modified'] ?? 'modified';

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

function VirtualFileList<T>({
  files,
  scrollRef,
  renderRow,
  itemKey,
}: {
  files: T[];
  scrollRef: React.RefObject<HTMLDivElement>;
  renderRow: (file: T) => React.ReactNode;
  itemKey: (file: T) => string;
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
    getItemKey: (index) => itemKey(files[index]),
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
  const [folderCursor, setFolderCursor] = useState<string | null>(null);
  const [groupCursor, setGroupCursor] = useState<FileChangeStatus | null>(null);
  const treeNavRef = useRef<FileTreeHandle>(null);
  const [selectedSides, setSelectedSides] = useState<SideRef[]>([]);
  const [edgeKey, setEdgeKey] = useState<string | null>(null);
  const selectionWrite = useRef(false);
  // openCenterDiff writes selectedFile again for the same row. A second effect
  // run (and Strict Mode's extra pass) must not collapse the set we just wrote.
  const echoedPrimary = useRef<string | null>(null);
  useEffect(() => {
    const key = selectedFile ? `${selectedFile.path}\0${selectedFile.staged ? '1' : '0'}` : '';
    if (key === echoedPrimary.current) return;
    echoedPrimary.current = key;
    if (selectionWrite.current) {
      selectionWrite.current = false;
      return;
    }
    setSelectedSides(
      selectedFile ? [{ path: selectedFile.path, staged: !!selectedFile.staged }] : [],
    );
    setEdgeKey(null);
  }, [selectedFile]);
  useEffect(() => {
    if (!fileTree) setFolderCursor(null);
  }, [fileTree]);
  const fileGroup = useUi((s) => s.fileGroup);
  const setFileGroup = useUi((s) => s.setFileGroup);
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
  const { collapsed, toggleGroup } = useChangeGroupCollapse();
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
  const [fileMenu, setFileMenu] = useState<
    | {
        x: number;
        y: number;
        kind: 'file';
        file: FileStatus;
        targets: FileStatus[];
        discard: { file: string; staged: boolean }[];
      }
    | { x: number; y: number; kind: 'folder'; path: string; files: FileStatus[] }
    | null
  >(null);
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

  // MERGE_MSG carries both the commit draft and the list of files that conflicted, so it is
  // read even when a draft already exists — resolved files stay badged until the merge ends.
  const [mergedPaths, setMergedPaths] = useState<string[]>([]);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void ipc
      .mergeMessage(path)
      .then((mergeMsg) => {
        if (cancelled) return;
        setMergedPaths(mergeMsg ? mergeConflictPaths(mergeMsg) : []);
        if (!mergeMsg || useCommitDraft.getState().drafts[path]) return;
        const message = mergeCommitMessage(mergeMsg);
        if (message) useCommitDraft.getState().setDraft(path, message);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [path, status]);

  const files = status?.files ?? [];
  const conflictedPaths = new Set(conflicts);
  // Conflicted earlier in this operation, not any more: git staged the resolution, which
  // otherwise looks exactly like a file it merged cleanly.
  const resolvedPaths = new Set(mergedPaths.filter((p) => !conflictedPaths.has(p)));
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
  // Grouping shares the Inspector's toggle; the tree view owns its own ordering.
  const grouped = fileGroup && !fileTree;
  const changedFiles = listFilesByPath(
    filterFiles(files, fileStatusPath, fileQuery),
    fileStatusPath,
    fileBucket,
    grouped,
  );
  const sidePath = (side: { file: FileStatus }) => side.file.path;
  const sideKey = (side: WorkingCopySide) => `${side.file.path}\0${side.staged ? '1' : '0'}`;
  const sideBucket = (side: { file: FileStatus; staged: boolean }): FileChangeStatus =>
    CHANGE_BUCKET[(side.staged ? side.file.staged : side.file.unstaged) ?? 'modified'] ??
    'modified';
  const changedSides = listFilesByPath(
    workingCopySides(changedFiles),
    sidePath,
    sideBucket,
    grouped,
  );
  const fileGroups = grouped ? groupFilesByStatus(changedSides, sideBucket) : null;
  useEffect(() => {
    if (!grouped) setGroupCursor(null);
  }, [grouped]);
  // Same bucket as the headers, so ↑/↓ skips a folded section. Enter/Space still
  // acts on the selected row, including a conflicted file folded into modified.
  const navSides = grouped ? filesInOpenGroups(changedSides, sideBucket, collapsed) : changedSides;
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
  const pinSelection = (side: SideRef) => {
    selectionWrite.current = true;
    setSelectedSides([side]);
    setEdgeKey(null);
    selectFile(side);
  };

  const showDiff = (file: FileStatus, staged: boolean, mode: FileViewFollowMode = 'now') => {
    setFolderCursor(null);
    pinSelection({ path: file.path, staged });
    followFileView(() => openCenterDiff({ path: file.path, staged }), mode);
  };

  const discardTargets = async (requests: { file: string; staged: boolean }[]) => {
    if (requests.length === 0) return;
    try {
      const failed = await ipc.discardFiles(path, requests);
      await refreshStatus();
      if (failed.length === 0) {
        playSystemSound('item-deleted');
        return;
      }
      const submodules = useRepo.getState().submodules;
      for (const file of failed) {
        toast.error(
          submodules.some((entry) => entry.path === file)
            ? `"${file}" is a submodule — open it as its own repository to discard the changes inside it.`
            : `Could not discard "${file}" — the change is still present.`,
        );
      }
    } catch (error) {
      toast.error(`Discard failed: ${(error as { message?: string }).message ?? error}`);
      await refreshStatus();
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
  const diffSide = (file: FileStatus) => isFullyIncluded(file);
  const menuTargets =
    fileMenu == null ? [] : fileMenu.kind === 'folder' ? fileMenu.files : fileMenu.targets;
  const menuDiscard =
    fileMenu == null
      ? []
      : fileMenu.kind === 'folder'
        ? fileMenu.files.map((file) => ({ file: file.path, staged: !!file.staged }))
        : fileMenu.discard;
  const menuMany = fileMenu?.kind === 'file' && menuTargets.length > 1;
  const menuPath =
    fileMenu == null ? '' : fileMenu.kind === 'folder' ? fileMenu.path : fileMenu.file.path;
  const menuFolder = fileMenu?.kind === 'folder';
  const menuNoun = menuFolder ? 'folder' : menuMany ? `${menuTargets.length} files` : 'file';
  const ignoreMenu = !fileMenu
    ? null
    : menuFolder
      ? gitignoreFolderMenu(menuPath)
      : gitignoreFileMenu(menuPath);
  const menuIncluded = commitInclusionState(menuTargets) === true;
  const submodulePath =
    fileMenu?.kind === 'file' && fileMenu.file.isSubmodule ? fileMenu.file.path : null;

  const includeTargets = (targets: FileStatus[], include: boolean, errorLabel: string) => {
    void run(async () => {
      for (const file of targets) {
        if (include) await ipc.stageFile(path, file.path);
        else await ipc.unstageFile(path, file.path);
      }
    }, errorLabel);
  };

  const toggleStage = (file: FileStatus) => {
    const included = isFullyIncluded(file);
    includeTargets([file], !included, included ? 'Exclude failed' : 'Include failed');
  };

  const filesForSides = (sides: readonly SideRef[]): FileStatus[] => {
    const wanted = new Set(sides.map((side) => side.path));
    const out: FileStatus[] = [];
    const seen = new Set<string>();
    for (const file of selectableFiles) {
      if (!wanted.has(file.path) || seen.has(file.path)) continue;
      seen.add(file.path);
      out.push(file);
    }
    return out;
  };

  const openFileMenu = (event: React.MouseEvent, file: FileStatus, staged: boolean) => {
    event.preventDefault();
    const clicked = { path: file.path, staged };
    const decision = menuSides(
      selectedSides.length > 0
        ? selectedSides
        : selectedFile
          ? [{ path: selectedFile.path, staged: !!selectedFile.staged }]
          : [],
      clicked,
    );
    if (decision.replace) pinSelection(clicked);
    const targets = filesForSides(decision.sides);
    setFileMenu({
      x: event.clientX,
      y: event.clientY,
      kind: 'file',
      file,
      targets: targets.length > 0 ? targets : [file],
      discard: discardRequests(decision.sides),
    });
  };

  const requestDiscard = (label: string, requests: { file: string; staged: boolean }[]) => {
    if (requests.length === 0) return;
    void confirmDialog({
      title: 'Confirm discard changes',
      description: `Changes can be restored by retrieving them from the ${trashLabel()}.`,
      path: label,
      confirmLabel: 'Discard changes',
      destructive: true,
    }).then((ok) => {
      if (ok) void discardTargets(requests);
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
      isMergeCommit: headCommit.parents.length > 1,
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

  const sideEdgeKey = (side: SideRef) => `${side.path}\0${side.staged ? '1' : '0'}`;

  const visibleWorkingSides = (): WorkingCopySide[] => {
    if (fileTree) {
      const items = treeNavRef.current?.visibleItems() as WorkingCopySide[] | undefined;
      if (items) return items;
    }
    if (grouped) return navSides;
    return changedSides;
  };

  const visibleSideRefs = (): SideRef[] =>
    visibleWorkingSides().map((side) => ({ path: side.file.path, staged: side.staged }));

  const scrollSelection = () => {
    requestAnimationFrame(() => {
      const root = listScrollRef.current;
      const edge = root?.querySelector('[data-selection-edge]');
      (edge ?? root?.querySelector('[data-selected-file-row]'))?.scrollIntoView({
        block: 'nearest',
      });
    });
  };

  const onSideClick = (file: FileStatus, staged: boolean, event: React.MouseEvent) => {
    const clicked = { path: file.path, staged };
    const mods = sideClickMods(event);
    setFolderCursor(null);
    setGroupCursor(null);
    if (!mods.shift && !mods.toggle) {
      if (conflictedPaths.has(file.path)) {
        pinSelection({ path: file.path, staged: false });
        openConflict(file.path);
        return;
      }
      showDiff(file, staged);
      return;
    }
    const current = useUi.getState().selectedFile;
    const primary = current ? { path: current.path, staged: !!current.staged } : null;
    const next = applySideClick(primary, selectedSides, clicked, visibleSideRefs(), mods);
    setSelectedSides(next.selected);
    setEdgeKey(mods.shift ? sideEdgeKey(clicked) : null);
    if (sameSide(primary, next.primary)) return;
    selectionWrite.current = true;
    if (!next.primary) {
      selectFile(null);
      return;
    }
    const nextPrimary = next.primary;
    selectFile(nextPrimary);
    if (conflictedPaths.has(nextPrimary.path)) return;
    followFileView(
      () => openCenterDiff({ path: nextPrimary.path, staged: nextPrimary.staged }),
      'now',
    );
  };

  const moveFileSelection = (direction: 1 | -1) => {
    dismissHints();
    if (navSides.length === 0) return false;
    const current = useUi.getState().selectedFile;
    const index = current
      ? navSides.findIndex(
          (side) => side.file.path === current.path && side.staged === !!current.staged,
        )
      : -1;
    const nextIndex = index < 0 ? (direction === 1 ? 0 : navSides.length - 1) : index + direction;
    const next = navSides[nextIndex];
    if (!next) return false;
    if (conflictedPaths.has(next.file.path)) {
      setFolderCursor(null);
      pinSelection({ path: next.file.path, staged: false });
    } else {
      showDiff(
        next.file,
        next.staged,
        fileViewFollowMode(Boolean(navSides[nextIndex + direction])),
      );
    }
    scrollSelection();
    return true;
  };

  const inspectorFocusSeq = useUi((s) => s.inspectorFocusSeq);
  useEffect(() => {
    if (!consumeFocusRequest('inspector', inspectorFocusSeq)) return;
    listScrollRef.current?.focus();
    if (!useUi.getState().selectedFile && changedSides[0]) {
      const first = changedSides[0];
      if (conflictedPaths.has(first.file.path)) {
        pinSelection({ path: first.file.path, staged: false });
      } else {
        showDiff(first.file, first.staged);
      }
    }
  }, [inspectorFocusSeq, changedSides, conflictedPaths]);

  // Same contract as Commit details: firstFileOpenDecision owns the tip→dock handoff.
  const wantFirstFile = useRef(true);
  useEffect(() => {
    wantFirstFile.current = true;
  }, [path]);
  useEffect(() => {
    const decision = firstFileOpenDecision({
      armed: wantFirstFile.current,
      listingCount: status === null ? null : changedSides.length,
      subjectOwns: useGraph.getState().selectedOid === null,
      dockEmpty: !useUi.getState().fileView,
      repoSettled: !useRepo.getState().provisional,
      emptyKeepsWaiting: true,
    });
    if (decision === 'wait') return;
    wantFirstFile.current = false;
    if (decision !== 'open') return;
    const first = changedSides[0];
    if (first) showDiff(first.file, first.staged);
    // showDiff is stable enough for this one-shot; listing it re-fires every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, changedSides]);

  useEffect(() => {
    if (!consumeFocusRequest('commitSummary', commitSummaryFocusSeq)) return;
    summaryRef.current?.focus();
  }, [commitSummaryFocusSeq]);

  const onGroupOutlineKey = (e: React.KeyboardEvent) => {
    if (!fileGroups) return false;
    const current = useUi.getState().selectedFile;
    const fileKey = current ? `${current.path}\0${current.staged ? '1' : '0'}` : null;
    const rows = groupOutlineRows(fileGroups, collapsed, sideKey);
    const cursor = groupCursor
      ? { kind: 'group' as const, status: groupCursor }
      : fileKey
        ? { kind: 'file' as const, key: fileKey }
        : null;
    const result = groupOutlineKey(rows, cursor, e.key);
    if (result.op === 'pass') return false;
    e.preventDefault();
    e.stopPropagation();
    if (result.op === 'expand' || result.op === 'collapse') {
      toggleGroup(result.status);
      return true;
    }
    if (result.op === 'primary') {
      toggleStatusGroup(result.status);
      return true;
    }
    if (result.op !== 'move') return true;
    if (result.cursor.kind === 'group') {
      // Passing a title leaves the open diff on the current file.
      setGroupCursor(result.cursor.status);
      return true;
    }
    setGroupCursor(null);
    const side = changedSides.find((item) => sideKey(item) === result.cursor.key);
    if (!side) return true;
    if (conflictedPaths.has(side.file.path)) {
      pinSelection({ path: side.file.path, staged: false });
    } else {
      showDiff(side.file, side.staged, fileViewFollowMode(result.further));
    }
    return true;
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    const scrollSelected = scrollSelection;
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedSides(selectAllSides(visibleSideRefs()));
      setEdgeKey(null);
      return;
    }
    if (
      (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
      e.shiftKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      e.preventDefault();
      e.stopPropagation();
      dismissHints();
      const current = useUi.getState().selectedFile;
      const anchor = current ? { path: current.path, staged: !!current.staged } : null;
      const next = shiftSelectStep(
        anchor,
        selectedSides,
        e.key === 'ArrowDown' ? 1 : -1,
        visibleSideRefs(),
      );
      if (!next) {
        moveFileSelection(e.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      setFolderCursor(null);
      setGroupCursor(null);
      setSelectedSides(next.selected);
      setEdgeKey(sideEdgeKey(next.edge));
      scrollSelected();
      return;
    }
    if (fileTree && treeNavRef.current?.onKeyDown(e)) {
      e.preventDefault();
      e.stopPropagation();
      dismissHints();
      scrollSelected();
      return;
    }
    if (grouped && onGroupOutlineKey(e)) {
      dismissHints();
      scrollSelected();
      return;
    }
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
    const entry = changedSides.find(
      (side) => side.file.path === current.path && side.staged === !!current.staged,
    );
    if (!entry) return;
    e.preventDefault();
    if (conflictedPaths.has(entry.file.path)) openConflict(entry.file.path);
    else if (e.key === 'Enter') showDiff(entry.file, entry.staged);
    else {
      const sides = selectedSides.filter((side) =>
        changedSides.some((item) => item.file.path === side.path && item.staged === side.staged),
      );
      if (sides.length > 1) {
        const targets = filesForSides(sides);
        if (targets.length === 0) return;
        const included = commitInclusionState(targets) === true;
        includeTargets(targets, !included, included ? 'Exclude failed' : 'Include failed');
        return;
      }
      toggleStage(entry.file);
    }
  };

  const filesInFolder = (folderPath: string) =>
    selectableFiles.filter((file) => file.path.startsWith(`${folderPath}/`));
  const toggleStatusGroup = (status: FileChangeStatus) => {
    const group = fileGroups?.find((item) => item.status === status);
    if (!group) return;
    const seen = new Set<string>();
    const selectable: FileStatus[] = [];
    for (const side of group.files) {
      if (conflictedPaths.has(side.file.path) || seen.has(side.file.path)) continue;
      seen.add(side.file.path);
      selectable.push(side.file);
    }
    if (selectable.length === 0) return;
    const included = commitInclusionState(selectable) === true;
    includeTargets(
      selectable,
      !included,
      included ? 'Exclude group failed' : 'Include group failed',
    );
  };

  const toggleFolder = (folderPath: string) => {
    const selectable = filesInFolder(folderPath);
    if (selectable.length === 0) return;
    const included = commitInclusionState(selectable) === true;
    includeTargets(
      selectable,
      !included,
      included ? 'Exclude folder failed' : 'Include folder failed',
    );
  };

  const renderFolderLeading = (folder: FileTreeFolder<WorkingCopySide>) => {
    const selectable = filesInFolder(folder.path);
    const checked = commitInclusionState(selectable);
    const included = checked === true;
    return (
      <Checkbox
        checked={checked}
        disabled={selectable.length === 0}
        aria-label={
          included ? `Exclude ${folder.path} from commit` : `Include ${folder.path} in commit`
        }
        onCheckedChange={() => toggleFolder(folder.path)}
        onClick={(event) => event.stopPropagation()}
      />
    );
  };

  const renderFile = (side: WorkingCopySide, depth?: number) => {
    const file = side.file;
    const sideRef = { path: file.path, staged: side.staged };
    const inSet = selectedSides.some((item) => sameSide(item, sideRef));
    const selected = fileHighlighted(
      folderCursor ?? groupCursor,
      selectedSides.length === 0 ? sameWorkingCopySide(selectedFile, side) : inSet,
    );
    const edge = edgeKey === sideKey(side);
    return conflictedPaths.has(file.path) ? (
      <FileListRow
        key={file.path}
        path={file.path}
        kind="conflicted"
        role="button"
        aria-selected={selected}
        data-selected-file-row={selected || undefined}
        data-selection-edge={edge || undefined}
        className={cn(
          'group w-full text-left',
          selected ? 'bg-list-selected' : 'hover:bg-list-danger',
        )}
        style={fileTree && depth !== undefined ? { paddingLeft: treeIndent(depth) } : undefined}
        onClick={(event) => onSideClick(file, false, event)}
        leading={
          <Hint label="Resolve the conflict before including this file" side="right">
            <Checkbox
              checked={false}
              disabled
              aria-label={`Resolve ${file.path} before including it`}
            />
          </Hint>
        }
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
        key={`${file.path}:${side.staged ? 'staged' : 'unstaged'}`}
        file={workingCopySideView(side)}
        resolved={resolvedPaths.has(file.path)}
        checked={side.staged}
        selected={selected}
        edge={edge}
        treeMode={fileTree}
        indent={fileTree && depth !== undefined ? treeIndent(depth) : undefined}
        onClick={(_file, event) => onSideClick(file, side.staged, event)}
        onPrimary={() =>
          void run(
            () => (side.staged ? ipc.unstageFile(path, file.path) : ipc.stageFile(path, file.path)),
            side.staged ? 'Exclude failed' : 'Include failed',
          )
        }
        onContextMenu={(event) => openFileMenu(event, file, side.staged)}
      />
    );
  };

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
      <ScrollView
        ref={listScrollRef}
        // The in-scroll StickyListHeader ("Changes") pins the top edge.
        topFlush
        tabIndex={0}
        aria-label="Changed files"
        data-focus-ring
        onKeyDown={onListKeyDown}
        onFocus={(event) => {
          if (event.target !== event.currentTarget) return;
          const current = useUi.getState().selectedFile;
          const currentIsVisible =
            current &&
            changedSides.some(
              (side) => side.file.path === current.path && side.staged === !!current.staged,
            );
          if (!currentIsVisible) moveFileSelection(1);
        }}
        onPointerDown={() => listScrollRef.current?.focus({ preventScroll: true })}
        className={cn('min-h-0 flex-1 px-2 outline-none', stickyListScrollPt(grouped))}
      >
        {status === null ? (
          <PaneEmpty
            icon={<Spinner className="size-5" />}
            title="Loading changes"
            description="Reading the working tree…"
          />
        ) : files.length === 0 ? (
          <div className="flex min-h-full flex-col">
            <WorkingCopyOpBanner path={path} />
            <PaneEmpty
              column
              icon={<CircleCheck />}
              title="Working tree clean"
              description="There are no changes to commit."
            />
          </div>
        ) : (
          <div>
            <StickyListHeader
              // pr-0: the action group is icon buttons, whose own padding is the edge gap.
              className="normal-case tracking-normal pr-0"
              action={
                files.length > 0 ? (
                  <span className="flex items-center gap-1">
                    <InspectorFileListTools />
                    {/* One arrangement control per mode, in a fixed 28px slot: Group
                        (flat) swaps with Fold (tree) without shifting Discard beside it. */}
                    <span className="flex w-7 items-center justify-center">
                      {fileTree ? (
                        <FileTreeFoldButton
                          state={foldState}
                          onFold={(mode) => setFold((current) => nextFold(current, mode))}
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
                onCheckedChange={() =>
                  void run(
                    () => (allIncluded ? ipc.unstageAll(path) : ipc.stageAll(path)),
                    allIncluded ? 'Exclude all failed' : 'Include all failed',
                  )
                }
              />
              Changes {countLabel(changedSides.length, workingCopySides(files).length)}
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
            {changedSides.length === 0 ? (
              <p className="px-2 pb-2 text-xs text-faint">
                {filtering && files.length > 0
                  ? 'No changes match the filter.'
                  : 'Working tree clean.'}
              </p>
            ) : fileTree ? (
              <FileTree
                items={changedSides}
                pathOf={sidePath}
                fileKey={sideKey}
                navRef={treeNavRef}
                folderCursor={folderCursor}
                activeFileKey={
                  selectedFile ? `${selectedFile.path}\0${selectedFile.staged ? '1' : '0'}` : null
                }
                onFolderCursor={setFolderCursor}
                onFolderPrimary={toggleFolder}
                onActivateFile={(side, further) => {
                  if (conflictedPaths.has(side.file.path)) {
                    setFolderCursor(null);
                    pinSelection({ path: side.file.path, staged: false });
                    return;
                  }
                  showDiff(side.file, side.staged, fileViewFollowMode(further));
                }}
                renderFile={renderFile}
                renderFolderLeading={renderFolderLeading}
                onFolderContextMenu={(event, folder) => {
                  const prefix = `${folder.path}/`;
                  setFileMenu({
                    x: event.clientX,
                    y: event.clientY,
                    kind: 'folder',
                    path: folder.path,
                    files: selectableFiles.filter((file) => file.path.startsWith(prefix)),
                  });
                }}
                fold={fold}
                onFoldState={setFoldState}
              />
            ) : fileGroups ? (
              // ponytail: grouped lists skip the virtualizer, matching Commit details.
              // Flatten header + rows into one virtualizer if a huge working tree drags.
              <FileStatusGroups
                groups={fileGroups}
                collapsed={collapsed}
                onToggle={toggleGroup}
                onPrimary={toggleStatusGroup}
                activeStatus={groupCursor}
                renderFile={renderFile}
                pathOf={sidePath}
                matchesSelection={(side) => sameWorkingCopySide(selectedFile, side)}
              />
            ) : (
              <VirtualFileList
                files={changedSides}
                scrollRef={listScrollRef}
                itemKey={(side) => `${side.file.path}:${side.staged ? 'staged' : 'unstaged'}`}
                renderRow={renderFile}
              />
            )}
          </div>
        )}
      </ScrollView>

      {fileMenu && ignoreMenu && (
        <ContextMenu x={fileMenu.x} y={fileMenu.y} onClose={() => setFileMenu(null)}>
          <Fragment>
            <FileMenuLabel path={menuPath} folder={menuFolder} />
            <FileActionsMenu
              repoPath={path}
              filePath={menuPath}
              source="working-copy"
              externalEditor={externalEditor}
              remotes={remotes}
              headBranch={repo?.headBranch ?? null}
              folder={menuFolder || menuMany}
              blameDisabled={
                menuMany || (fileMenu.kind === 'file' && !canBlameWorkingCopy(fileMenu.file))
              }
              openExtra={
                <Fragment>
                  {submodulePath && (
                    <DropdownMenuItem
                      disabled={menuMany}
                      onClick={() => {
                        if (submodulePath) useRepo.getState().open(`${path}/${submodulePath}`);
                      }}
                    >
                      <FolderGit2 /> Open submodule
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    disabled={fileMenuItemDisabled('edit', menuFolder, menuMany)}
                    onClick={() => openEditor(menuPath)}
                  >
                    <FileText /> Edit in app
                  </DropdownMenuItem>
                </Fragment>
              }
            />
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={menuTargets.length === 0}
              onClick={() =>
                includeTargets(
                  menuTargets,
                  !menuIncluded,
                  menuFolder
                    ? menuIncluded
                      ? 'Exclude folder failed'
                      : 'Include folder failed'
                    : menuIncluded
                      ? 'Exclude failed'
                      : 'Include failed',
                )
              }
            >
              <StageIcon staged={menuIncluded} />{' '}
              {menuIncluded ? `Exclude ${menuNoun} from commit` : `Include ${menuNoun} in commit`}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={menuTargets.length === 0}
              onClick={() =>
                useUi.getState().openDialog('createStash', {
                  paths: menuTargets.map((file) => file.path),
                })
              }
            >
              <Archive />{' '}
              {menuFolder
                ? 'Stash this folder…'
                : menuMany
                  ? `Stash ${menuTargets.length} files…`
                  : 'Stash this file…'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={fileMenuItemDisabled(
                'ignore-file',
                menuFolder || menuMany,
                !ignoreMenu.enabled,
              )}
              onClick={() =>
                void run(() => ipc.appendGitignore(path, ignoreMenu.file.pattern), 'Ignore failed')
              }
            >
              <FileX /> {ignoreMenu.file.label}
            </DropdownMenuItem>
            {ignoreMenu.folders.length > 0 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={!ignoreMenu.enabled || menuMany}>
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
                disabled={fileMenuItemDisabled('ignore-extension', menuFolder || menuMany)}
                onClick={() => {
                  const pattern = ignoreMenu.extension?.pattern;
                  if (pattern) void run(() => ipc.appendGitignore(path, pattern), 'Ignore failed');
                }}
              >
                <FileX /> {ignoreMenu.extension.label}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              destructive
              disabled={menuTargets.length === 0}
              onClick={() => requestDiscard(menuPath, menuDiscard)}
            >
              <Eraser /> {menuMany ? `Discard ${menuTargets.length} files…` : 'Discard changes…'}
            </DropdownMenuItem>
          </Fragment>
        </ContextMenu>
      )}

      {status !== null && undoParent && headCommit?.isHead && !amend && (
        <HeadCommitStrip
          mode="last"
          summary={headCommit.summary}
          shortOid={headCommit.shortOid}
          authorTime={headCommit.author.time}
          showUndo
          undoDisabled={
            !!busy ||
            committing ||
            sequencerInProgress ||
            repo?.state === 'merge' ||
            repo?.state === 'rebase'
          }
          onUndo={undoLastCommit}
        />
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
                'h-0.5 w-10 rounded-pill transition-colors',
                resizing ? 'bg-primary' : 'bg-transparent group-hover/handle:bg-accent-60',
              )}
            />
          </div>
          <div className="flex flex-col gap-panel-gap p-panel">
            {reviewBusy && (
              <div className="rounded-shape border border-accent-30 bg-accent-5 text-xs leading-relaxed">
                <div className="flex items-center justify-between py-panel-gap pl-panel pr-1">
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
                <div className="flex items-center gap-2 px-panel pb-panel-gap text-muted">
                  <Logo size={18} animated="loop" className="logo-draw-loop shrink-0" />
                  <span key={waitIndex} className="animate-fade-in">
                    {REVIEW_WAIT_MESSAGES[waitIndex % REVIEW_WAIT_MESSAGES.length]}
                  </span>
                </div>
              </div>
            )}
            {!reviewBusy && review && reviewCurrent && (
              <div className="rounded-shape border border-accent-30 bg-accent-5 text-xs leading-relaxed">
                <div className="flex items-center justify-between py-panel-gap pl-panel pr-1">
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
                <div className="max-h-56 overflow-y-auto px-panel pb-panel-gap">
                  <AiText text={review.text} />
                </div>
              </div>
            )}
            <EditableShell>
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
                    'h-9 min-w-0 flex-1 bg-transparent pl-3 text-sm font-medium text-foreground outline-none',
                    'placeholder:font-normal placeholder:text-faint',
                    summary.length > 50 ? 'pr-24' : 'pr-9',
                  )}
                />
                {summary.length > 50 && (
                  <span
                    className={cn(
                      'pointer-events-none absolute right-9 font-mono text-[10px] tabular-nums',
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
                      className="absolute right-1.5"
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
              <div className="mx-3 h-px bg-border-subtle" />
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
                  'min-h-[72px] resize-none rounded-none border-0 bg-transparent px-3 py-2 text-xs leading-relaxed text-foreground shadow-none focus-visible:border-0 focus-visible:ring-0',
                  commitBoxHeight === null ? 'max-h-[260px]' : 'max-h-[600px] overflow-y-auto',
                )}
              />
            </EditableShell>
            <div className="flex items-center gap-panel-gap">
              <div className="mr-auto flex min-w-0 items-center gap-panel-gap">
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                  <Checkbox
                    checked={amend}
                    onCheckedChange={(v) => setAmend(v === true)}
                    disabled={allowEmpty}
                  />
                  <MessageCircleReply className="size-3" /> Amend
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                  <Checkbox
                    checked={allowEmpty}
                    onCheckedChange={(v) => setEmpty(v === true)}
                    disabled={amend || stagedFiles.length > 0 || repo?.state === 'merge'}
                  />
                  <MessageCirclePlus className="size-3" /> Empty
                </label>
              </div>
              <div className="flex shrink-0 items-center gap-panel-gap">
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
                      variant="secondary"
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
            <HeadCommitStrip
              mode="amending"
              summary={headCommit.summary}
              shortOid={headCommit.shortOid}
              authorTime={headCommit.author.time}
            />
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
