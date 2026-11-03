/**
 * How the file dock reads one file. `preview` renders it (a document, a table)
 * instead of diffing it; `blame` and `history` follow the subject, so they keep
 * the path when the selected commit changes.
 */
export type FileViewKind = 'diff' | 'blame' | 'history' | 'preview';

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

/** A dock row with no path is not a file. Startup can hold that shape for a frame. */
export function dockFileTarget(
  fileView: { target?: FileViewTarget | null } | null | undefined,
): FileViewTarget | null {
  const target = fileView?.target;
  if (!target?.path) return null;
  return target;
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

/**
 * File the working-copy list should select so the dock matches a row.
 * Prefer the path already on screen. Null when the list has nothing to select.
 */
export function workingCopyPreviewTarget(
  files: ReadonlyArray<{ path: string; staged?: unknown; unstaged?: unknown }>,
  currentPath: string | null,
): { path: string; staged: boolean } | null {
  const changed = files.filter((file) => file.staged || file.unstaged);
  if (changed.length === 0) return null;
  const file = changed.find((item) => item.path === currentPath) ?? changed[0];
  return { path: file.path, staged: !file.unstaged && !!file.staged };
}

/** Right-dock empty copy. History with no commit is not an empty commit. */
export function dockEmptyCopy(
  surface: 'changes' | 'history',
  subjectKind: 'none' | 'workingCopy' | 'commit' | 'stash',
): { title: string; description: string } {
  if (surface === 'history' && subjectKind === 'none') {
    return {
      title: 'No commit selected',
      description: 'Pick a commit in the graph to see its files.',
    };
  }
  if (surface === 'history') {
    return {
      title: 'No files',
      description: 'This commit did not change any files.',
    };
  }
  return {
    title: 'No changes',
    description: 'The working copy is clean.',
  };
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

export function fileViewOpen(
  kind: 'blame' | 'history' | 'preview',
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
  // Blame and Preview read one revision, so an explicit rev wins over the
  // revision already on screen.
  const readsRevision = kind === 'blame' || kind === 'preview';
  const oid = readsRevision ? (rev ?? undefined) : same ? current.target.oid : undefined;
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
