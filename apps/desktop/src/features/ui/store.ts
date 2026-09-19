import type { GraphScope } from '@angkorgit/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { saveBootTabs } from '@/core/ipc';
import { whenIdle } from '@/shared/idle';
import { replaceRepoTabPaths } from './repoTabs';
import { type FileView, type FileViewTarget, fileViewOpen, keepWholeFile } from './workspace';

export type { FileView, FileViewTarget };
export type CenterDiffTarget = FileViewTarget;

export type DiffViewMode = 'inline' | 'split';

export type WorkspaceLayoutMode = 'standard' | 'preview' | 'desktop';

/** Changes / History tab inside Desktop layout — session-only; always starts on Changes. */
export type DesktopSurface = 'changes' | 'history';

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
  /** Oldest-first plan order (dialog top = oldest). */
  orderOids?: string[];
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
  diffView: DiffViewMode;
  wordDiff: boolean;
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
  fileTree: boolean;
  fileGroup: boolean;
  fileFilterOpen: boolean;
  fileFilterFocusSeq: number;
  inspectorFocusSeq: number;
  graphFocusSeq: number;
  commitSummaryFocusSeq: number;
  commitBoxHeight: number | null;
  /** Standard = Graph|Inspector|Diff; Preview = Inspector-over-Graph | Diff; Desktop = Changes/History. */
  workspaceLayout: WorkspaceLayoutMode;
  /** Session-only: clicking the active layout requests its default panel proportions. */
  workspaceLayoutResetRequest: { mode: WorkspaceLayoutMode } | null;
  /** Session-only Desktop tab; not persisted — reload / enter Desktop always Changes. */
  desktopSurface: DesktopSurface;
  /** Session-only: last History commit so Changes → History can restore selection. */
  desktopHistoryOid: string | null;
  /** Graph author as muted text after the message, or avatar left of the message. */
  graphAuthorMode: GraphAuthorMode;
  /** Which refs the Graph walks, per repository path — Cursor keeps this per repo too. */
  graphScopes: Record<string, GraphScope>;
  /** Session-only: Graph date column becomes a drag handle for reorder. */
  reorderMode: boolean;
  /** Session-only: mute all Hints (e.g. while a Graph reorder drag is held). */
  hintsSuspended: boolean;

  setReorderMode: (on: boolean) => void;
  setHintsSuspended: (on: boolean) => void;
  setGraphAuthorMode: (mode: GraphAuthorMode) => void;
  setGraphScope: (path: string, scope: GraphScope) => void;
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
  setDiffView: (mode: DiffViewMode) => void;
  setWordDiff: (on: boolean) => void;
  setFullFileDiff: (on: boolean) => void;
  setWrapLines: (on: boolean) => void;
  selectFile: (file: { path: string; staged: boolean } | null) => void;
  openCenterDiff: (target: FileViewTarget) => void;
  closeCenterDiff: () => void;
  openBrowserView: (target: BrowserViewTarget) => void;
  closeBrowserView: () => void;
  openRangeDiff: (target: RangeDiffTarget) => void;
  closeRangeDiff: () => void;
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
  moveRepoTab: (from: string, to: string) => void;
  markWorktreeTab: (path: string, isWorktree: boolean) => void;
  setCommitBoxHeight: (height: number | null) => void;
  setWorkspaceLayout: (mode: WorkspaceLayoutMode) => void;
  setDesktopSurface: (surface: DesktopSurface) => void;
  setDesktopHistoryOid: (oid: string | null) => void;
  setFileTree: (on: boolean) => void;
  setFileGroup: (on: boolean) => void;
  setFileFilterOpen: (on: boolean) => void;
  focusInspector: () => void;
  focusGraph: () => void;
  focusCommitSummary: () => void;
}

export const focusRequests = { inspectorConsumed: 0, commitSummaryConsumed: 0 };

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
    (set) => ({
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
      diffView: 'inline',
      wordDiff: true,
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
      fileTree: false,
      fileGroup: false,
      fileFilterOpen: false,
      fileFilterFocusSeq: 0,
      inspectorFocusSeq: 0,
      graphFocusSeq: 0,
      commitSummaryFocusSeq: 0,
      commitBoxHeight: null,
      workspaceLayout: 'standard',
      workspaceLayoutResetRequest: null,
      desktopSurface: 'changes',
      desktopHistoryOid: null,
      graphAuthorMode: 'avatar',
      graphScopes: {},
      reorderMode: false,
      hintsSuspended: false,

      setReorderMode: (reorderMode) => set({ reorderMode }),
      setHintsSuspended: (hintsSuspended) => set({ hintsSuspended }),
      setGraphAuthorMode: (graphAuthorMode) => set({ graphAuthorMode }),
      setGraphScope: (path, scope) =>
        set((s) => ({ graphScopes: { ...s.graphScopes, [path]: scope } })),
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
      setWordDiff: (wordDiff) => set({ wordDiff }),
      setFullFileDiff: (fullFileDiff) => set({ fullFileDiff }),
      setWrapLines: (wrapLines) => set({ wrapLines }),
      selectFile: (selectedFile) => set({ selectedFile }),
      openCenterDiff: (target) =>
        set((s) => ({
          fileView: { kind: s.fileView?.kind ?? 'diff', target },
          browserView: null,
          rangeDiff: null,
          multiDiff: null,
          fullFileDiff: keepWholeFile(s.fileView?.target, target, s.fullFileDiff),
        })),
      closeCenterDiff: () => set({ fileView: null, selectedFile: null }),
      openBrowserView: (browserView) =>
        set({ browserView, rangeDiff: null, multiDiff: null, centerEditor: null }),
      closeBrowserView: () => set({ browserView: null }),
      openRangeDiff: (rangeDiff) =>
        set({ rangeDiff, multiDiff: null, fileView: null, browserView: null, selectedFile: null }),
      closeRangeDiff: () => set({ rangeDiff: null }),
      openMultiDiff: (multiDiff) =>
        set({ multiDiff, rangeDiff: null, fileView: null, browserView: null, selectedFile: null }),
      closeMultiDiff: () => set({ multiDiff: null }),
      openEditor: (centerEditor) => set({ centerEditor, browserView: null }),
      closeEditor: () => set({ centerEditor: null }),
      openFileHistory: (file) =>
        set((s) => {
          const next = fileViewOpen('history', file, s.fileView, s.selectedFile);
          return {
            ...next,
            browserView: null,
            fullFileDiff: keepWholeFile(s.fileView?.target, next.fileView.target, s.fullFileDiff),
          };
        }),
      closeFileHistory: () =>
        set((s) => (s.fileView ? { fileView: { ...s.fileView, kind: 'diff' } } : s)),
      openBlame: (file, rev = null) =>
        set((s) => {
          const next = fileViewOpen('blame', file, s.fileView, s.selectedFile, rev);
          return {
            ...next,
            browserView: null,
            fullFileDiff: keepWholeFile(s.fileView?.target, next.fileView.target, s.fullFileDiff),
          };
        }),
      closeBlame: () =>
        set((s) => (s.fileView ? { fileView: { ...s.fileView, kind: 'diff' } } : s)),
      openConflict: (conflictFile) => set({ conflictFile }),
      addRepoTab: (path) =>
        set((s) => (s.repoTabs.includes(path) ? s : { repoTabs: [...s.repoTabs, path] })),
      replaceRepoTab: (currentPath, nextPath) =>
        set((s) =>
          currentPath === nextPath
            ? s
            : {
                repoTabs: replaceRepoTabPaths(s.repoTabs, currentPath, nextPath),
                worktreeTabs: s.worktreeTabs.filter((path) => path !== currentPath),
              },
        ),
      closeRepoTab: (path) =>
        set((s) => ({
          repoTabs: s.repoTabs.filter((t) => t !== path),
          worktreeTabs: s.worktreeTabs.filter((t) => t !== path),
        })),
      closeAllTabs: () =>
        set({
          repoTabs: [],
          worktreeTabs: [],
        }),
      moveRepoTab: (from, to) =>
        set((s) => {
          const fromIdx = s.repoTabs.indexOf(from);
          const toIdx = s.repoTabs.indexOf(to);
          if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return s;
          const repoTabs = [...s.repoTabs];
          repoTabs.splice(fromIdx, 1);
          repoTabs.splice(toIdx, 0, from);
          return { repoTabs };
        }),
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
      setWorkspaceLayout: (workspaceLayout) =>
        set((s) =>
          s.workspaceLayout === workspaceLayout
            ? { workspaceLayoutResetRequest: { mode: workspaceLayout } }
            : workspaceLayout === 'desktop'
              ? { workspaceLayout, desktopSurface: 'changes' as const }
              : { workspaceLayout },
        ),
      setDesktopSurface: (desktopSurface) => set({ desktopSurface }),
      setDesktopHistoryOid: (desktopHistoryOid) => set({ desktopHistoryOid }),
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
        const saved = (persisted ?? {}) as Partial<UiState>;
        return {
          ...current,
          ...saved,
          fullFileDiff: false,
        };
      },
      partialize: (state) => ({
        diffView: state.diffView,
        wordDiff: state.wordDiff,
        wrapLines: state.wrapLines,
        repoTabs: state.repoTabs,
        worktreeTabs: state.worktreeTabs,
        fileTree: state.fileTree,
        fileGroup: state.fileGroup,
        commitBoxHeight: state.commitBoxHeight,
        workspaceLayout: state.workspaceLayout,
        graphAuthorMode: state.graphAuthorMode,
        graphScopes: state.graphScopes,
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
