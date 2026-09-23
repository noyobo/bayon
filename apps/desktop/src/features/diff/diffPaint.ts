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
  expandWholeTextDiff,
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
  /**
   * Pre-expand hunk list used to map change-bar indexes after whole-file merge.
   * Same as `diff` when nothing was merged away.
   */
  stageSource: FileDiff | null;
};

/** Expand chrome from a single-side Diff document. */
export function expandFromSide(
  diff: FileDiff,
  lineCount: number | null,
  expandable: boolean,
  wholeFile: boolean,
  onExpand: (hunkIndex: number, kind: ExpansionKind) => void,
): DiffExpand | null {
  if (wholeFile) {
    return { gaps: [], eof: isDiffFullyExpanded(diff, lineCount), onExpand };
  }
  if (!expandable) {
    return isDiffFullyExpanded(diff, null) ? { gaps: [], eof: true, onExpand } : null;
  }
  return {
    gaps: expansionRows(diff, lineCount),
    eof: isDiffFullyExpanded(diff, lineCount),
    onExpand,
  };
}

/**
 * Working-copy Diff paint: mixed sides become one scroll; Expand stays on the
 * side that owns each Hunk. Consumes Diff document `sides` — does not load.
 *
 * Whole file means fill every gap with file text. Mixed sides combine first,
 * then expand once — expanding each side alone would paint the file twice.
 */
export function assembleWorkingCopyPaint({
  shown,
  sides,
  expand,
  expandable,
  lineCount,
  wholeFile,
  onlySide,
}: {
  shown: FileDiff | null;
  sides: { unstaged: DiffDocumentSide; staged: DiffDocumentSide } | null;
  expand: (hunkIndex: number, kind: ExpansionKind) => void;
  expandable: boolean;
  lineCount: number | null;
  wholeFile: boolean;
  /** When a file has both sides, the list row picks one. That side is the scroll. */
  onlySide?: 'staged' | 'unstaged';
}): DiffPaint | null {
  if (!sides) {
    if (!shown) return null;
    return {
      diff: shown,
      expand: expandFromSide(shown, lineCount, expandable, wholeFile, expand),
      origin: null,
      stageSource: null,
    };
  }

  const unstagedOriginal = sides.unstaged.original;
  const stagedOriginal = sides.staged.original;

  if (unstagedOriginal && stagedOriginal) {
    if (onlySide) {
      const picked = onlySide === 'staged' ? sides.staged : sides.unstaged;
      if (picked.shown) {
        return {
          diff: picked.shown,
          expand: expandFromSide(
            picked.shown,
            picked.lineCount,
            picked.expandable,
            wholeFile,
            picked.expand,
          ),
          origin: null,
          stageSource: null,
        };
      }
    }
    const combined = combineWorkingCopyDiffs(unstagedOriginal, stagedOriginal)!;
    const onExpand = (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => {
      if (staged == null) {
        expand(hunkIndex, kind);
        return;
      }
      (staged ? sides.staged : sides.unstaged).expand(hunkIndex, kind);
    };

    if (wholeFile) {
      // Prefer workdir text; index text is the fallback when only staged remains mid-load.
      const lines = sides.unstaged.lines ?? sides.staged.lines;
      const count = lines?.length ?? sides.unstaged.lineCount ?? sides.staged.lineCount;
      const canFill = expandable && !!lines;
      const diff = canFill ? expandWholeTextDiff(combined.diff, lines!) : combined.diff;
      return {
        diff,
        expand: { gaps: [], eof: isDiffFullyExpanded(diff, count), onExpand },
        origin: combined.origin,
        stageSource: combined.diff,
      };
    }

    const unstagedBody = sides.unstaged.shown;
    const stagedBody = sides.staged.shown;
    if (!unstagedBody || !stagedBody) {
      const paint = unstagedBody ?? stagedBody ?? shown;
      if (!paint) return null;
      return {
        diff: paint,
        expand: expandFromSide(paint, lineCount, expandable, false, expand),
        origin: combined.origin,
        stageSource: null,
      };
    }
    const shownCombined = combineWorkingCopyDiffs(unstagedBody, stagedBody)!;
    const gaps = combinedExpansionRows(
      unstagedBody,
      stagedBody,
      sides.unstaged.lineCount,
      sides.staged.lineCount,
      shownCombined.origin,
    );
    return {
      diff: shownCombined.diff,
      expand: { gaps, eof: false, onExpand },
      origin: shownCombined.origin,
      stageSource: null,
    };
  }

  const paint =
    (unstagedOriginal ? sides.unstaged.shown : null) ??
    (stagedOriginal ? sides.staged.shown : null) ??
    shown;
  if (!paint) return null;
  return {
    diff: paint,
    expand: expandFromSide(paint, lineCount, expandable, wholeFile, expand),
    origin: null,
    stageSource: null,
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
    stageSource: null,
  };
}
