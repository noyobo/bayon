export type WorkspaceLayout = 'standard' | 'preview';

export interface WorkspaceInput {
  layout: WorkspaceLayout;
  sidebarOpen: boolean;
  previewSidebarOpen: boolean;
  conflictFile: unknown;
  centerDiff: unknown;
  centerEditor: unknown;
  centerFileHistory: unknown;
  centerBlame: unknown;
}

export interface WorkspaceView {
  layout: WorkspaceLayout;
  showSidebar: boolean;
  showPreviewSidebar: boolean;
  graphCovered: boolean;
  diffInCenter: boolean;
  showDiffDock: boolean;
  focusMode: boolean;
}

export function workspaceView(s: WorkspaceInput): WorkspaceView {
  const takeover = !!s.centerEditor;
  const fileView = !!(s.centerDiff || s.centerBlame || s.centerFileHistory);
  const preview = s.layout === 'preview';
  const focusMode = false;
  const diffInCenter = fileView && !takeover && !preview;
  const showDiffDock = preview && !takeover;
  return {
    layout: s.layout,
    showSidebar: s.sidebarOpen && !preview && !focusMode && !diffInCenter,
    showPreviewSidebar: preview && s.previewSidebarOpen && !s.conflictFile,
    graphCovered: takeover || diffInCenter,
    diffInCenter,
    showDiffDock,
    focusMode,
  };
}

export function applyLayout(layout: WorkspaceLayout): {
  layout: WorkspaceLayout;
  previewSidebarOpen: false;
} {
  return { layout, previewSidebarOpen: false };
}

export function sidebarToggle(s: {
  layout: WorkspaceLayout;
  sidebarOpen: boolean;
  previewSidebarOpen: boolean;
  conflictFile: unknown;
  centerDiff: unknown;
  centerBlame?: unknown;
  centerFileHistory?: unknown;
}):
  | { previewSidebarOpen: boolean }
  | { centerDiff: null; centerBlame: false; centerFileHistory: false; sidebarOpen: boolean }
  | { sidebarOpen: boolean }
  | Record<string, never> {
  if (s.layout === 'preview') {
    if (s.conflictFile) return {};
    return { previewSidebarOpen: !s.previewSidebarOpen };
  }
  if (s.centerDiff || s.centerBlame || s.centerFileHistory) {
    return { centerDiff: null, centerBlame: false, centerFileHistory: false, sidebarOpen: true };
  }
  return { sidebarOpen: !s.sidebarOpen };
}

/** When the Inspector subject changes, Blame / File history keep the path; Diff still closes. */
export function followFileSubject(
  fileViewOn: boolean,
  file: { path: string; oid?: string } | null,
  selectedOid: string | null,
): { action: 'keep' } | { action: 'update'; path: string; oid?: string } | { action: 'close' } {
  if (fileViewOn && file) {
    if (selectedOid) {
      return file.oid === selectedOid
        ? { action: 'keep' }
        : { action: 'update', path: file.path, oid: selectedOid };
    }
    return file.oid ? { action: 'update', path: file.path } : { action: 'keep' };
  }
  if (file?.oid && file.oid !== selectedOid) return { action: 'close' };
  return { action: 'keep' };
}

export function sidebarSetOpen(
  s: { layout: WorkspaceLayout; conflictFile: unknown },
  open: boolean,
): { previewSidebarOpen: boolean } | { sidebarOpen: boolean } | Record<string, never> {
  if (s.layout === 'preview') {
    if (s.conflictFile) return {};
    return { previewSidebarOpen: open };
  }
  return { sidebarOpen: open };
}
