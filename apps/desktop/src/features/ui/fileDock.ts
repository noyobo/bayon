import type { FileView, FileViewTarget } from './workspace';
import { fileViewOpen, keepWholeFile } from './workspace';

export type FileListCursor = { path: string; staged: boolean } | null;

/** Close the File dock and clear the list cursor together. */
export function closeFileDock(): { fileView: null; selectedFile: null } {
  return { fileView: null, selectedFile: null };
}

/** Open Diff (or keep current kind) for a target; list cursor follows the path. */
export function openDiffInDock(
  target: FileViewTarget,
  current: FileView | null,
  fullFileDiff: boolean,
): {
  fileView: FileView;
  selectedFile: FileListCursor;
  browserView: null;
  rangeDiff: null;
  multiDiff: null;
  fullFileDiff: boolean;
} {
  return {
    fileView: { kind: current?.kind ?? 'diff', target },
    selectedFile: { path: target.path, staged: target.staged ?? false },
    browserView: null,
    rangeDiff: null,
    multiDiff: null,
    fullFileDiff: keepWholeFile(current?.target, target, fullFileDiff),
  };
}

/** Blame / File history open — keeps selectedFile in sync via fileViewOpen. */
export function openFollowViewInDock(
  kind: 'blame' | 'history',
  file: string,
  current: FileView | null,
  selectedFile: FileListCursor,
  fullFileDiff: boolean,
  rev?: string | null,
): {
  fileView: FileView;
  selectedFile: FileListCursor;
  browserView: null;
  fullFileDiff: boolean;
} {
  const next = fileViewOpen(kind, file, current, selectedFile, rev);
  return {
    ...next,
    browserView: null,
    fullFileDiff: keepWholeFile(current?.target, next.fileView.target, fullFileDiff),
  };
}
