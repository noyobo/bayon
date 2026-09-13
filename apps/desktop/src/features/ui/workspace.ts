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
  const takeover = !!(s.centerEditor || s.centerFileHistory || s.centerBlame);
  const hasDiff = !!s.centerDiff;
  const preview = s.layout === 'preview';
  const focusMode = !!(s.centerFileHistory || s.centerBlame) && !s.centerEditor && !s.centerDiff;
  const diffInCenter = hasDiff && !takeover && !preview;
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
}):
  | { previewSidebarOpen: boolean }
  | { centerDiff: null; sidebarOpen: boolean }
  | { sidebarOpen: boolean }
  | Record<string, never> {
  if (s.layout === 'preview') {
    if (s.conflictFile) return {};
    return { previewSidebarOpen: !s.previewSidebarOpen };
  }
  if (s.centerDiff) {
    return { centerDiff: null, sidebarOpen: true };
  }
  return { sidebarOpen: !s.sidebarOpen };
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
