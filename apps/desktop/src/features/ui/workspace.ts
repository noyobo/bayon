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
  centerEditor: unknown;
}

export interface WorkspaceView {
  graphCovered: boolean;
  showDiffDock: boolean;
}

export function workspaceView(s: WorkspaceInput): WorkspaceView {
  const takeover = !!s.centerEditor;
  return {
    graphCovered: takeover,
    showDiffDock: !takeover,
  };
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
