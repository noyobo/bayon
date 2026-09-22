import type { FileDiff } from '@bayon/core';
import {
  combineWorkingCopyDiffs,
  type DiffDocumentSide,
  type WorkingCopyHunkOrigin,
} from './diffDocument';
import { isDiffFullyExpanded } from './flatDiff';
import {
  combinedExpansionRows,
  type ExpansionKind,
  type ExpansionRow,
  expansionRows,
} from './textDiffExpansion';

/**
 * One Expand paint interface. Callers never see lineCount vs gaps forks.
 * `eof` is resolved here so FlatDiff / wrap share one rule.
 */
export type DiffExpand = {
  gaps: readonly ExpansionRow[];
  eof: boolean;
  onExpand: (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => void;
};

export type DiffPaint = {
  diff: FileDiff;
  expand: DiffExpand | null;
  /** Mixed working-copy hunk origins for the change-bar. */
  origin: WorkingCopyHunkOrigin[] | null;
};

/** Expand chrome from a single-side Diff document. */
export function expandFromSide(
  diff: FileDiff,
  lineCount: number | null,
  expandable: boolean,
  wholeFile: boolean,
  onExpand: (hunkIndex: number, kind: ExpansionKind) => void,
): DiffExpand | null {
  if (wholeFile || !expandable) {
    return isDiffFullyExpanded(diff, null) ? { gaps: [], eof: true, onExpand } : null;
  }
  if (lineCount == null) return null;
  return {
    gaps: expansionRows(diff, lineCount),
    eof: isDiffFullyExpanded(diff, lineCount),
    onExpand,
  };
}

/**
 * Working-copy Diff paint: mixed sides become one scroll; Expand stays on the
 * side that owns each Hunk. Consumes Diff document `sides` — does not load.
 */
export function assembleWorkingCopyPaint({
  shown,
  sides,
  expand,
  expandable,
  lineCount,
  wholeFile,
}: {
  shown: FileDiff | null;
  sides: { unstaged: DiffDocumentSide; staged: DiffDocumentSide } | null;
  expand: (hunkIndex: number, kind: ExpansionKind) => void;
  expandable: boolean;
  lineCount: number | null;
  wholeFile: boolean;
}): DiffPaint | null {
  if (!sides) {
    if (!shown) return null;
    return {
      diff: shown,
      expand: expandFromSide(shown, lineCount, expandable, wholeFile, expand),
      origin: null,
    };
  }

  const unstagedBody = wholeFile ? sides.unstaged.original : sides.unstaged.shown;
  const stagedBody = wholeFile ? sides.staged.original : sides.staged.shown;
  const combined =
    unstagedBody && stagedBody ? combineWorkingCopyDiffs(unstagedBody, stagedBody) : null;

  if (combined && unstagedBody && stagedBody) {
    const onExpand = (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => {
      if (staged == null) {
        expand(hunkIndex, kind);
        return;
      }
      (staged ? sides.staged : sides.unstaged).expand(hunkIndex, kind);
    };
    const gaps = wholeFile
      ? []
      : combinedExpansionRows(
          unstagedBody,
          stagedBody,
          sides.unstaged.lineCount,
          sides.staged.lineCount,
          combined.origin,
        );
    return {
      diff: combined.diff,
      expand: wholeFile
        ? isDiffFullyExpanded(combined.diff, null)
          ? { gaps: [], eof: true, onExpand }
          : null
        : { gaps, eof: false, onExpand },
      origin: combined.origin,
    };
  }

  const paint = combined?.diff ?? shown;
  if (!paint) return null;
  return {
    diff: paint,
    expand: expandFromSide(paint, lineCount, expandable, wholeFile, expand),
    origin: combined?.origin ?? null,
  };
}

/** Commit / history Diff paint — one side only. */
export function assembleCommitPaint(
  shown: FileDiff | null,
  lineCount: number | null,
  expandable: boolean,
  wholeFile: boolean,
  onExpand: (hunkIndex: number, kind: ExpansionKind) => void,
): DiffPaint | null {
  if (!shown) return null;
  return {
    diff: shown,
    expand: expandFromSide(shown, lineCount, expandable, wholeFile, onExpand),
    origin: null,
  };
}
