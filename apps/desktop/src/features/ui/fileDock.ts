import { previewKindFor } from '@bayon/core';
import type { FileView, FileViewTarget } from './workspace';
import { fileViewOpen } from './workspace';

export type FileListCursor = { path: string; staged: boolean } | null;

/** Close the File dock and clear the list cursor together. */
export function closeFileDock(): { fileView: null; selectedFile: null } {
  return { fileView: null, selectedFile: null };
}

/**
 * Open a target in the dock: Diff, or whatever kind is already on screen so
 * Blame / History / Preview stay put while the user steps through files. A
 * Preview that lands on a file with no renderer falls back to Diff instead of
 * showing an empty pane. `defaultKind` is the settings answer for a first open.
 */
export function openDiffInDock(
  target: FileViewTarget,
  current: FileView | null,
  fullFileDiff: boolean,
  defaultKind: 'diff' | 'preview' = 'diff',
): {
  fileView: FileView;
  selectedFile: FileListCursor;
  browserView: null;
  rangeDiff: null;
  fullFileDiff: boolean;
} {
  const wanted = current?.kind ?? defaultKind;
  const kind = wanted === 'preview' && !previewKindFor(target.path) ? 'diff' : wanted;
  return {
    fileView: { kind, target },
    selectedFile: { path: target.path, staged: target.staged ?? false },
    browserView: null,
    rangeDiff: null,
    fullFileDiff,
  };
}

/** Blame / File history / Preview open — keeps selectedFile in sync via fileViewOpen. */
export function openFollowViewInDock(
  kind: 'blame' | 'history' | 'preview',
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
    fullFileDiff,
  };
}
