import { defaultFileViewKind } from '@bayon/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { saveBootTabs } from '@/core/ipc';
import { useSettings } from '@/features/settings/store';
import { whenIdle } from '@/shared/idle';
import {
  closeFileDock,
  matchesComparison,
  openDiffInDock,
  openFollowViewInDock,
  swapRangeComparison,
} from './fileDock';
import {
  clampMove,
  closeOtherRepoTabs,
  closeTabsToTheRight,
  dropRepoTab,
  orderRepoTabs,
  pinPath,
  replaceRepoTabPaths,
  unpinPath,
} from './repoTabs';
import { type FileView, type FileViewKind, type FileViewTarget } from './workspace';

export type { FileView, FileViewKind, FileViewTarget };
export type CenterDiffTarget = FileViewTarget;
export { consumeFocusRequest, focusRequests } from './focusRequest';

export type DiffViewMode = 'inline' | 'split';
export type DiffViewPreference = DiffViewMode | 'auto';

/** How a modified image is painted. Added and deleted images ignore this. */
export type ImageDiffMode = 'two-up' | 'swipe' | 'onion' | 'difference';

/** Changes / History tab — session-only; always starts on Changes. */
export type PreviewSurface = 'changes' | 'history';

/** Graph commit author: muted name after the message, or Gravatar on the left. */
export type GraphAuthorMode = 'text' | 'avatar';

export interface GraphColumns {
  author: boolean;
  message: boolean;
  hash: boolean;
  date: boolean;
}

export const DEFAULT_GRAPH_COLUMNS: GraphColumns = {
  author: true,
  message: true,
  hash: true,
  date: true,
};

export type DialogKind =
  | 'clone'
  | 'createBranch'
  | 'createTag'
  | 'createStash'
  | 'settings'
  | 'rename'
  | 'interactiveRebase'
  | 'squashCommits'
  | 'createPullRequest'
  | 'cherryPick'
  | 'createWorktree'
  | 'editRemotes'
  | 'commitBox'
  | null;

export type CommandPaletteMode =
  | 'commands'
  | 'fileHistory'
  | 'blame'
  | 'theme'
  | 'showOnGraph'
  | 'merge'
  | 'rebase'
  | 'squashMerge'
  | 'compare';

export interface RangeDiffTarget {
  fromOid: string;
  toOid: string;
  fromLabel?: string;
  toLabel?: string;
}

/** Cursor-style stacked diffs for one commit (parent → commit). */
export interface MultiDiffTarget {
  oid: string;
  label?: string;
  path?: string;
}

export interface BrowserViewTab {
  url: string;
  label: string;
}

export interface BrowserViewTarget {
  tabs: BrowserViewTab[];
  activeUrl: string;
}

export interface InteractiveRebasePreset {
  baseOid: string;
  squashOids?: string[];
  dropOids?: string[];
}

export interface SquashCommitsPreset {
  baseOid: string;
  squashOntoOid: string;
  /** Folded commits — excludes squashOntoOid. */
  toSquashOids: string[];
}

export interface CherryPickPreset {
  oids: string[];
}

export interface CreateWorktreePreset {
  branch?: string;
  oid?: string;
}

export interface StashPreset {
  paths: string[];
}

export interface ClonePreset {
  url: string;
  into: string;
  branch?: string;
}

export type DialogContext =
  | string
  | InteractiveRebasePreset
  | SquashCommitsPreset
  | CherryPickPreset
  | CreateWorktreePreset
  | StashPreset
  | ClonePreset
  | null;

interface UiState {
  terminalOpen: boolean;
  paletteOpen: boolean;
  /** Session-only: which ⌘K list to show when the palette opens. */
  paletteIntent: CommandPaletteMode;
  recentReposOpen: boolean;
  branchSwitcherOpen: boolean;
  tagsPanelOpen: boolean;
  stashesPanelOpen: boolean;
  worktreesPanelOpen: boolean;
  panelsOpen: boolean;
  dialog: DialogKind;
  dialogContext: DialogContext;
  diffView: DiffViewPreference;
  commitDiffScope: 'file' | 'all';
  imageDiffMode: ImageDiffMode;
  wordDiff: boolean;
  showWhitespace: boolean;
  ignoreWhitespace: boolean;
  ignoreWhitespaceWorking: boolean;
  fullFileDiff: boolean;
  wrapLines: boolean;
  selectedFile: { path: string; staged: boolean } | null;
  fileView: FileView | null;
  browserView: BrowserViewTarget | null;
  rangeDiff: RangeDiffTarget | null;
  multiDiff: MultiDiffTarget | null;
  centerEditor: string | null;
  conflictFile: string | null;
  repoTabs: string[];
  worktreeTabs: string[];
  pinnedTabs: string[];
  fileTree: boolean;
  fileGroup: boolean;
  fileFilterOpen: boolean;
  fileFilterFocusSeq: number;
  inspectorFocusSeq: number;
  graphFocusSeq: number;
  commitSummaryFocusSeq: number;
  commitBoxHeight: number | null;
  /** Session-only: StatusBar Reset layout bumps this to restore default panel proportions. */
  workspaceLayoutResetRequest: number | null;
  /** Session-only tab; not persisted — reload always starts on Changes. */
  previewSurface: PreviewSurface;
  /** Session-only: last History commit so Changes → History can restore selection. */
  previewHistoryOid: string | null;
  /** Graph author as muted text after the message, or avatar left of the message. */
  graphAuthorMode: GraphAuthorMode;
  /**
   * Current branch also walks upstream and base. Off matches
   * `git log --oneline --decorate --graph`: that branch only.
   * All branches and a picked ref ignore it.
   */
  showIncomingChanges: boolean;
  /** Session-only: Graph date column becomes a drag handle for reorder. */
  reorderMode: boolean;
  /** Repository the mode was enabled for. */
  reorderModePath: string | null;
  /** Session-only: mute all Hints (e.g. while a Graph reorder drag is held). */
  hintsSuspended: boolean;

  setReorderMode: (on: boolean, path?: string) => void;
  setHintsSuspended: (on: boolean) => void;
  setGraphAuthorMode: (mode: GraphAuthorMode) => void;
  setShowIncomingChanges: (on: boolean) => void;
  toggleTerminal: () => void;
  setPaletteOpen: (open: boolean) => void;
  openPalette: (intent?: CommandPaletteMode) => void;
  setRecentReposOpen: (open: boolean) => void;
  setBranchSwitcherOpen: (open: boolean) => void;
  setTagsPanelOpen: (open: boolean) => void;
  setStashesPanelOpen: (open: boolean) => void;
  setWorktreesPanelOpen: (open: boolean) => void;
  setPanelsOpen: (open: boolean) => void;
  openDialog: (dialog: DialogKind, context?: DialogContext) => void;
  closeDialog: () => void;
  setDiffView: (mode: DiffViewPreference) => void;
  setCommitDiffScope: (scope: 'file' | 'all') => void;
  setImageDiffMode: (mode: ImageDiffMode) => void;
  setWordDiff: (on: boolean) => void;
  setShowWhitespace: (on: boolean) => void;
  setIgnoreWhitespace: (on: boolean) => void;
  setIgnoreWhitespaceWorking: (on: boolean) => void;
  setFullFileDiff: (on: boolean) => void;
  setWrapLines: (on: boolean) => void;
  selectFile: (file: { path: string; staged: boolean } | null) => void;
  openCenterDiff: (target: FileViewTarget) => void;
  closeCenterDiff: () => void;
  openBrowserView: (target: BrowserViewTarget) => void;
  closeBrowserView: () => void;
  /** Switch how the dock reads the current file, keeping its path and revision. */
  setFileViewKind: (kind: FileViewKind) => void;
  openFilePreview: (file: string, rev?: string | null) => void;
  closeFilePreview: () => void;
  openRangeDiff: (target: RangeDiffTarget) => void;
  closeRangeDiff: () => void;
  swapRangeDiff: () => void;
  openMultiDiff: (target: MultiDiffTarget) => void;
  closeMultiDiff: () => void;
  openEditor: (file: string) => void;
  closeEditor: () => void;
  openFileHistory: (file: string) => void;
  closeFileHistory: () => void;
  openBlame: (file: string, rev?: string | null) => void;
  closeBlame: () => void;
  openConflict: (file: string | null) => void;
  addRepoTab: (path: string) => void;
  replaceRepoTab: (currentPath: string, nextPath: string) => void;
  closeRepoTab: (path: string) => void;
  closeAllTabs: () => void;
  closeOtherTabs: (keep: string) => void;
  closeTabsToTheRight: (from: string) => void;
  moveRepoTab: (from: string, to: string) => void;
  pinTab: (path: string) => void;
  unpinTab: (path: string) => void;
  markWorktreeTab: (path: string, isWorktree: boolean) => void;
  setCommitBoxHeight: (height: number | null) => void;
  resetWorkspaceLayout: () => void;
  setFileTree: (on: boolean) => void;
  setFileGroup: (on: boolean) => void;
  setFileFilterOpen: (on: boolean) => void;
  focusInspector: () => void;
  focusGraph: () => void;
  focusCommitSummary: () => void;
}

let dialogReturnFocus: HTMLElement | null = null;

const captureDialogFocus = () => {
  const active = document.activeElement;
  dialogReturnFocus = active instanceof HTMLElement ? active : null;
};

const restoreDialogFocus = () => {
  const target = dialogReturnFocus;
  dialogReturnFocus = null;
  if (target && document.contains(target)) {
    requestAnimationFrame(() => target.focus());
  }
};

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      terminalOpen: false,
      paletteOpen: false,
      paletteIntent: 'commands',
      recentReposOpen: false,
      branchSwitcherOpen: false,
      tagsPanelOpen: false,
      stashesPanelOpen: false,
      worktreesPanelOpen: false,
      panelsOpen: false,
      dialog: null,
      dialogContext: null,
      diffView: 'auto',
      commitDiffScope: 'file',
      imageDiffMode: 'two-up',
      wordDiff: true,
      showWhitespace: true,
      ignoreWhitespace: false,
      ignoreWhitespaceWorking: false,
      fullFileDiff: false,
      wrapLines: false,
      selectedFile: null,
      fileView: null,
      browserView: null,
      rangeDiff: null,
      multiDiff: null,
      centerEditor: null,
      conflictFile: null,
      repoTabs: [],
      worktreeTabs: [],
      pinnedTabs: [],
      fileTree: false,
      fileGroup: false,
      fileFilterOpen: false,
      fileFilterFocusSeq: 0,
      inspectorFocusSeq: 0,
      graphFocusSeq: 0,
      commitSummaryFocusSeq: 0,
      commitBoxHeight: null,
      workspaceLayoutResetRequest: null,
      previewSurface: 'changes',
      previewHistoryOid: null,
      graphAuthorMode: 'avatar',
      showIncomingChanges: true,
      reorderMode: false,
      reorderModePath: null,
      hintsSuspended: false,

      setReorderMode: (reorderMode, path) =>
        set({ reorderMode, reorderModePath: reorderMode ? (path ?? null) : null }),
      setHintsSuspended: (hintsSuspended) => set({ hintsSuspended }),
      setGraphAuthorMode: (graphAuthorMode) => set({ graphAuthorMode }),
      setShowIncomingChanges: (showIncomingChanges) => set({ showIncomingChanges }),
      toggleTerminal: () => set((s) => ({ terminalOpen: !s.terminalOpen })),
      setPaletteOpen: (open) =>
        set(open ? { paletteOpen: true } : { paletteOpen: false, paletteIntent: 'commands' }),
      openPalette: (intent = 'commands') => set({ paletteOpen: true, paletteIntent: intent }),
      setRecentReposOpen: (recentReposOpen) => set({ recentReposOpen }),
      setBranchSwitcherOpen: (branchSwitcherOpen) => set({ branchSwitcherOpen }),
      setTagsPanelOpen: (tagsPanelOpen) => set({ tagsPanelOpen }),
      setStashesPanelOpen: (stashesPanelOpen) => set({ stashesPanelOpen }),
      setWorktreesPanelOpen: (worktreesPanelOpen) => set({ worktreesPanelOpen }),
      setPanelsOpen: (panelsOpen) => set({ panelsOpen }),
      openDialog: (dialog, context = null) => {
        captureDialogFocus();
        set({ dialog, dialogContext: context });
      },
      closeDialog: () => {
        set({ dialog: null, dialogContext: null });
        restoreDialogFocus();
      },
      setDiffView: (diffView) => set({ diffView }),
      setCommitDiffScope: (commitDiffScope) => set({ commitDiffScope }),
      setImageDiffMode: (imageDiffMode) => set({ imageDiffMode }),
      setWordDiff: (wordDiff) => set({ wordDiff }),
      setShowWhitespace: (showWhitespace) => set({ showWhitespace }),
      setIgnoreWhitespace: (ignoreWhitespace) => set({ ignoreWhitespace }),
      setIgnoreWhitespaceWorking: (ignoreWhitespaceWorking) => set({ ignoreWhitespaceWorking }),
      setFullFileDiff: (fullFileDiff) => set({ fullFileDiff }),
      setWrapLines: (wrapLines) => set({ wrapLines }),
      selectFile: (selectedFile) => set({ selectedFile }),
      openCenterDiff: (target) =>
        set((s) => {
          if (matchesComparison(target, s.rangeDiff)) {
            return { ...openDiffInDock(target, null, s.fullFileDiff), rangeDiff: s.rangeDiff };
          }
          return openDiffInDock(
            target,
            s.fileView,
            s.fullFileDiff,
            defaultFileViewKind(target.path, useSettings.getState().previewKinds),
          );
        }),
      closeCenterDiff: () => set(closeFileDock()),
      openBrowserView: (browserView) => set({ browserView, rangeDiff: null, centerEditor: null }),
      closeBrowserView: () => set({ browserView: null }),
      setFileViewKind: (kind) =>
        set((s) => (s.fileView ? { fileView: { ...s.fileView, kind } } : s)),
      openFilePreview: (file, rev = null) =>
        set((s) =>
          openFollowViewInDock(
            'preview',
            file,
            s.fileView,
            s.selectedFile,
            s.fullFileDiff,
            rev ?? s.fileView?.target.oid ?? null,
          ),
        ),
      closeFilePreview: () => get().setFileViewKind('diff'),
      openRangeDiff: (rangeDiff) =>
        set((s) => ({
          ...(matchesComparison(s.fileView?.target, s.rangeDiff) &&
          !matchesComparison(s.fileView?.target, rangeDiff)
            ? closeFileDock()
            : {}),
          rangeDiff,
          browserView: null,
          multiDiff: null,
          previewSurface: 'history',
        })),
      closeRangeDiff: () => set({ rangeDiff: null }),
      swapRangeDiff: () =>
        set((s) =>
          s.rangeDiff && s.rangeDiff.fromOid !== s.rangeDiff.toOid
            ? swapRangeComparison(s.rangeDiff, s.fileView, s.fullFileDiff)
            : s,
        ),
      openMultiDiff: (multiDiff) => set({ multiDiff, rangeDiff: null, browserView: null }),
      closeMultiDiff: () => set({ multiDiff: null }),
      openEditor: (centerEditor) => set({ centerEditor, browserView: null }),
      closeEditor: () => set({ centerEditor: null }),
      openFileHistory: (file) =>
        set((s) =>
          openFollowViewInDock('history', file, s.fileView, s.selectedFile, s.fullFileDiff),
        ),
      closeFileHistory: () =>
        set((s) => (s.fileView ? { fileView: { ...s.fileView, kind: 'diff' } } : s)),
      openBlame: (file, rev = null) =>
        set((s) =>
          openFollowViewInDock('blame', file, s.fileView, s.selectedFile, s.fullFileDiff, rev),
        ),
      closeBlame: () =>
        set((s) => (s.fileView ? { fileView: { ...s.fileView, kind: 'diff' } } : s)),
      openConflict: (conflictFile) => set({ conflictFile }),
      addRepoTab: (path) =>
        set((s) => (s.repoTabs.includes(path) ? s : { repoTabs: [...s.repoTabs, path] })),
      replaceRepoTab: (currentPath, nextPath) =>
        set((s) => {
          if (currentPath === nextPath) return s;
          const pinnedTabs = s.pinnedTabs.map((path) => (path === currentPath ? nextPath : path));
          return {
            ...orderRepoTabs(replaceRepoTabPaths(s.repoTabs, currentPath, nextPath), pinnedTabs),
            worktreeTabs: s.worktreeTabs.filter((path) => path !== currentPath),
          };
        }),
      closeRepoTab: (path) =>
        set((s) => ({
          ...dropRepoTab(s.repoTabs, s.pinnedTabs, path),
          worktreeTabs: s.worktreeTabs.filter((t) => t !== path),
        })),
      closeAllTabs: () =>
        set({
          repoTabs: [],
          worktreeTabs: [],
          pinnedTabs: [],
        }),
      closeOtherTabs: (keep) =>
        set((s) => {
          const next = closeOtherRepoTabs(s.repoTabs, s.pinnedTabs, keep);
          return {
            ...next,
            worktreeTabs: s.worktreeTabs.filter((path) => next.repoTabs.includes(path)),
          };
        }),
      closeTabsToTheRight: (from) =>
        set((s) => {
          const next = closeTabsToTheRight(s.repoTabs, s.pinnedTabs, from);
          return {
            ...next,
            worktreeTabs: s.worktreeTabs.filter((path) => next.repoTabs.includes(path)),
          };
        }),
      moveRepoTab: (from, to) =>
        set((s) => {
          const repoTabs = clampMove(s.repoTabs, s.pinnedTabs, from, to);
          return repoTabs === s.repoTabs ? s : { repoTabs };
        }),
      pinTab: (path) => set((s) => pinPath(s.repoTabs, s.pinnedTabs, path)),
      unpinTab: (path) => set((s) => unpinPath(s.repoTabs, s.pinnedTabs, path)),
      markWorktreeTab: (path, isWorktree) =>
        set((s) => {
          const has = s.worktreeTabs.includes(path);
          if (has === isWorktree) return s;
          return {
            worktreeTabs: isWorktree
              ? [...s.worktreeTabs, path]
              : s.worktreeTabs.filter((t) => t !== path),
          };
        }),
      setCommitBoxHeight: (commitBoxHeight) => set({ commitBoxHeight }),
      resetWorkspaceLayout: () =>
        set((s) => ({
          workspaceLayoutResetRequest: (s.workspaceLayoutResetRequest ?? 0) + 1,
        })),
      setFileTree: (fileTree) => set({ fileTree }),
      setFileGroup: (fileGroup) => set({ fileGroup }),
      setFileFilterOpen: (on) =>
        set((s) => ({
          fileFilterOpen: on,
          fileFilterFocusSeq: on ? s.fileFilterFocusSeq + 1 : s.fileFilterFocusSeq,
        })),
      focusInspector: () => set((s) => ({ inspectorFocusSeq: s.inspectorFocusSeq + 1 })),
      focusGraph: () => set((s) => ({ graphFocusSeq: s.graphFocusSeq + 1 })),
      focusCommitSummary: () =>
        set((s) => ({ commitSummaryFocusSeq: s.commitSummaryFocusSeq + 1 })),
    }),
    {
      name: 'angkorgit-ui',
      merge: (persisted, current) => {
        const saved = {
          ...((persisted ?? {}) as Partial<UiState> & { workspaceLayout?: unknown }),
        };
        delete saved.workspaceLayout;
        return {
          ...current,
          ...saved,
          ignoreWhitespace: Boolean(saved.ignoreWhitespace ?? current.ignoreWhitespace),
          ignoreWhitespaceWorking: Boolean(
            saved.ignoreWhitespaceWorking ?? current.ignoreWhitespaceWorking,
          ),
        };
      },
      partialize: (state) => ({
        diffView: state.diffView,
        commitDiffScope: state.commitDiffScope,
        imageDiffMode: state.imageDiffMode,
        wordDiff: state.wordDiff,
        showWhitespace: state.showWhitespace,
        ignoreWhitespace: state.ignoreWhitespace,
        ignoreWhitespaceWorking: state.ignoreWhitespaceWorking,
        wrapLines: state.wrapLines,
        fullFileDiff: state.fullFileDiff,
        repoTabs: state.repoTabs,
        worktreeTabs: state.worktreeTabs,
        pinnedTabs: state.pinnedTabs,
        fileTree: state.fileTree,
        fileGroup: state.fileGroup,
        commitBoxHeight: state.commitBoxHeight,
        graphAuthorMode: state.graphAuthorMode,
        showIncomingChanges: state.showIncomingChanges,
      }),
    },
  ),
);

{
  let last = '';
  useUi.subscribe((state) => {
    const key = state.repoTabs.join('\0');
    if (key === last) return;
    last = key;
    whenIdle(() => void saveBootTabs(state.repoTabs));
  });
}
