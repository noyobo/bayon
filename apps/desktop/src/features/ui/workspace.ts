export type WorkspaceLayout = 'standard' | 'preview';

export type FileViewKind = 'diff' | 'blame' | 'history';

export interface FileViewTarget {
  path: string;
  staged?: boolean;
  oid?: string;
  oldPath?: string | null;
  fromOid?: string;
  toOid?: string;
}

export interface FileView {
  kind: FileViewKind;
  target: FileViewTarget;
}

export interface WorkspaceInput {
  layout: WorkspaceLayout;
  sidebarOpen: boolean;
  previewSidebarOpen: boolean;
  conflictFile: unknown;
  fileView: FileView | null;
  centerEditor: unknown;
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
  const fileViewOn = !!s.fileView;
  const preview = s.layout === 'preview';
  const focusMode = false;
  const diffInCenter = fileViewOn && !takeover && !preview;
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
  fileView: FileView | null;
}):
  | { previewSidebarOpen: boolean }
  | { fileView: null; selectedFile: null; sidebarOpen: boolean }
  | { sidebarOpen: boolean }
  | Record<string, never> {
  if (s.layout === 'preview') {
    if (s.conflictFile) return {};
    return { previewSidebarOpen: !s.previewSidebarOpen };
  }
  if (s.fileView) {
    return { fileView: null, selectedFile: null, sidebarOpen: true };
  }
  return { sidebarOpen: !s.sidebarOpen };
}

export function fileViewFollowsSubject(fileView: FileView | null | undefined): boolean {
  return fileView?.kind === 'blame' || fileView?.kind === 'history';
}

/** Leaving a commit for the working copy: Blame / File history keep the path; Diff still closes. */
export function followFileSubject(
  fileView: FileView | null,
  selectedOid: string | null,
): { action: 'keep' } | { action: 'update'; path: string; oid?: string } | { action: 'close' } {
  const file = fileView ? { path: fileView.target.path, oid: fileView.target.oid } : null;
  if (fileViewFollowsSubject(fileView) && file) {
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

/** Show whole file follows path / oid / staged. Kind can change; identity cannot. */
export function keepWholeFile(
  current: FileViewTarget | null | undefined,
  next: FileViewTarget | null | undefined,
  fullFileDiff: boolean,
): boolean {
  return (
    fullFileDiff &&
    current?.path === next?.path &&
    current?.oid === next?.oid &&
    current?.staged === next?.staged
  );
}

export function fileViewOpen(
  kind: 'blame' | 'history',
  file: string,
  current: FileView | null,
  selectedFile: { path: string; staged: boolean } | null,
  rev?: string | null,
): { fileView: FileView; selectedFile: { path: string; staged: boolean } | null } {
  const same = current?.target.path === file;
  const staged = rev
    ? undefined
    : same
      ? current.target.staged
      : selectedFile?.path === file
        ? selectedFile.staged
        : undefined;
  const oid = kind === 'blame' ? (rev ?? undefined) : same ? current.target.oid : undefined;
  return {
    fileView: { kind, target: { path: file, oid, staged } },
    selectedFile:
      kind === 'blame' && rev
        ? selectedFile
        : {
            path: file,
            staged:
              selectedFile?.path === file
                ? selectedFile.staged
                : (same && current.target.staged) || false,
          },
  };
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
