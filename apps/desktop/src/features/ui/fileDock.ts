import { previewKindFor } from '@bayon/core';
import type { RangeDiffTarget } from './store';
import type { FileView, FileViewTarget } from './workspace';
import { fileViewOpen } from './workspace';

export type FileListCursor = { path: string; staged: boolean } | null;

/** Close the File dock and clear the list cursor together. */
export function closeFileDock(): { fileView: null; selectedFile: null } {
  return { fileView: null, selectedFile: null };
}

/**
 * Open a target in the dock. Blame / History / Preview stay put while the user
 * steps through files, so the kind on screen wins; Diff is both the resting
 * state and an explicit choice, so it re-asks `defaultKind` — otherwise the
 * first file you look at pins the dock to Diff for the rest of the session and
 * "Open as preview" never takes effect. A Preview that lands on a file with no
 * renderer falls back to Diff instead of showing an empty pane.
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
  const wanted = current && current.kind !== 'diff' ? current.kind : defaultKind;
  const kind = wanted === 'preview' && !previewKindFor(target.path) ? 'diff' : wanted;
  return {
    fileView: { kind, target },
    selectedFile: { path: target.path, staged: target.staged ?? false },
    browserView: null,
    rangeDiff: null,
    fullFileDiff,
  };
}

export function matchesComparison(
  file: FileViewTarget | null | undefined,
  range: RangeDiffTarget | null,
): boolean {
  return !!range && file?.fromOid === range.fromOid && file.toOid === range.toOid;
}

/** Publish the direction and its open file together, so the dock reads the same range as the list. */
export function swapRangeComparison(
  range: RangeDiffTarget,
  fileView: FileView | null,
  fullFileDiff: boolean,
) {
  const rangeDiff: RangeDiffTarget = {
    fromOid: range.toOid,
    toOid: range.fromOid,
    fromLabel: range.toLabel,
    toLabel: range.fromLabel,
  };
  const current = fileView?.target;
  if (!current || !matchesComparison(current, range)) return { rangeDiff };

  const target = {
    path: current.oldPath ?? current.path,
    oldPath: current.oldPath ? current.path : null,
    fromOid: rangeDiff.fromOid,
    toOid: rangeDiff.toOid,
  };
  return { ...openDiffInDock(target, null, fullFileDiff), rangeDiff };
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
