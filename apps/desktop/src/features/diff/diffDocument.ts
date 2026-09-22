import type { FileDiff } from '@bayon/core';
import { useEffect, useRef, useState } from 'react';
import { ipc } from '@/core/ipc';
import type { FileViewTarget } from '@/features/ui/workspace';
import { type ExpansionKind, useExpandedDiff } from './textDiffExpansion';

export type WorkingCopyHunkOrigin = { staged: boolean; index: number };

/** One scroll of unstaged+staged hunks, file order. Check color is the staged bit. */
export function combineWorkingCopyDiffs(
  unstaged: FileDiff | null,
  staged: FileDiff | null,
): { diff: FileDiff; origin: WorkingCopyHunkOrigin[] } | null {
  if (!unstaged && !staged) return null;
  if (!unstaged) {
    return {
      diff: staged!,
      origin: staged!.hunks.map((_, index) => ({ staged: true, index })),
    };
  }
  if (!staged) {
    return {
      diff: unstaged,
      origin: unstaged.hunks.map((_, index) => ({ staged: false, index })),
    };
  }
  const parts = [
    ...unstaged.hunks.map((hunk, index) => ({ hunk, staged: false, index })),
    ...staged.hunks.map((hunk, index) => ({ hunk, staged: true, index })),
  ].sort((a, b) => a.hunk.oldStart - b.hunk.oldStart || a.hunk.newStart - b.hunk.newStart);
  return {
    diff: {
      ...unstaged,
      oldPath: unstaged.oldPath ?? staged.oldPath,
      additions: unstaged.additions + staged.additions,
      deletions: unstaged.deletions + staged.deletions,
      hunks: parts.map((part) => part.hunk),
    },
    origin: parts.map((part) => ({ staged: part.staged, index: part.index })),
  };
}

export interface DiffDocumentSide {
  original: FileDiff | null;
  shown: FileDiff | null;
  expand: (hunkIndex: number, kind: ExpansionKind) => void;
  expandable: boolean;
  lineCount: number | null;
  /** Split file text used for Expand / whole-file fill. */
  lines: string[] | null;
}

export interface DiffDocument {
  loading: boolean;
  error: string | null;
  reload: () => void;
  shown: FileDiff | null;
  original: FileDiff | null;
  expand: (hunkIndex: number, kind: ExpansionKind) => void;
  expandable: boolean;
  lineCount: number | null;
  mixed: boolean;
  sides: { unstaged: DiffDocumentSide; staged: DiffDocumentSide } | null;
}

function nonemptyDiff(diff: FileDiff | null): FileDiff | null {
  if (!diff) return null;
  if (
    diff.hunks.length === 0 &&
    diff.additions === 0 &&
    diff.deletions === 0 &&
    !diff.isBinary &&
    !diff.isImage
  ) {
    return null;
  }
  return diff;
}

function documentKey(
  repoPath: string,
  target: FileViewTarget,
  reloadToken: number,
  ignoreWhitespace: boolean,
): string {
  return [
    repoPath,
    target.path,
    target.oid ?? '',
    target.fromOid ?? '',
    target.toOid ?? '',
    target.oldPath ?? '',
    target.staged ?? false,
    ignoreWhitespace,
    reloadToken,
  ].join('|');
}

/**
 * Diff document — load + file text + Expand for one FileViewTarget.
 * Keeps the previous FileDiff on screen until the next one arrives.
 * Never clears text as a remount signal; Expand only uses text whose key matches the painted Diff.
 */
export function useDiffDocument({
  repoPath,
  target,
  wholeFile,
  ignoreWhitespace = false,
  refreshKey = '',
  enabled = true,
}: {
  repoPath: string;
  target: FileViewTarget | null;
  wholeFile: boolean;
  ignoreWhitespace?: boolean;
  /** Extra invalidation (e.g. Working copy status signature). */
  refreshKey?: string;
  enabled?: boolean;
}): DiffDocument {
  const [reloadToken, setReloadToken] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [painted, setPainted] = useState<{
    key: string;
    workingCopy: boolean;
    unstaged: FileDiff | null;
    staged: FileDiff | null;
    commit: FileDiff | null;
  } | null>(null);
  const [texts, setTexts] = useState<{
    key: string;
    unstaged: string | null;
    staged: string | null;
    commit: string | null;
  } | null>(null);
  const requestSeq = useRef(0);
  const textSeq = useRef(0);

  const key =
    enabled && repoPath && target
      ? documentKey(repoPath, target, reloadToken, ignoreWhitespace)
      : null;
  const filePath = target?.path ?? '';
  const oid = target?.oid;
  const fromOid = target?.fromOid;
  const toOid = target?.toOid;
  const oldPath = target?.oldPath ?? null;
  const staged = target?.staged ?? false;

  useEffect(() => {
    if (!key || !target) {
      setPainted(null);
      setTexts(null);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    const seq = ++requestSeq.current;
    setLoading(true);
    const isWorkingCopy = target.oid === undefined && !target.fromOid;
    const isRange = !!(target.fromOid && target.toOid);
    const t = target;

    const run = async () => {
      try {
        if (isWorkingCopy) {
          const [unstaged, nextStaged] = await Promise.all([
            ipc.diffFile(repoPath, t.path, false, undefined, ignoreWhitespace).then(nonemptyDiff),
            ipc.diffFile(repoPath, t.path, true, undefined, ignoreWhitespace).then(nonemptyDiff),
          ]);
          if (cancelled || seq !== requestSeq.current) return;
          setPainted({ key, workingCopy: true, unstaged, staged: nextStaged, commit: null });
        } else {
          let next: FileDiff | null = null;
          if (isRange && t.fromOid && t.toOid) {
            const diffs = await ipc.rangeDiff(
              repoPath,
              t.fromOid,
              t.toOid,
              undefined,
              ignoreWhitespace,
            );
            const match = diffs.find((d) => d.path === t.path);
            next = match ? nonemptyDiff(match) : null;
          } else if (t.oid) {
            next = nonemptyDiff(
              await ipc.commitFileDiff(
                repoPath,
                t.oid,
                t.path,
                t.oldPath ?? null,
                undefined,
                ignoreWhitespace,
              ),
            );
          }
          if (cancelled || seq !== requestSeq.current) return;
          setPainted({
            key,
            workingCopy: false,
            unstaged: null,
            staged: null,
            commit: next,
          });
        }
        if (cancelled || seq !== requestSeq.current) return;
        setError(null);
      } catch (err) {
        if (!cancelled && seq === requestSeq.current) {
          setError(String((err as { message?: string }).message ?? err));
          setPainted({
            key,
            workingCopy: isWorkingCopy,
            unstaged: null,
            staged: null,
            commit: null,
          });
        }
      } finally {
        if (!cancelled && seq === requestSeq.current) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // refreshKey invalidates Working copy after stage/discard
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshKey, repoPath, filePath, oid, fromOid, toOid, oldPath, staged, ignoreWhitespace]);

  useEffect(() => {
    if (!key || !target) return;
    let cancelled = false;
    const seq = ++textSeq.current;
    const isWorkingCopy = target.oid === undefined && !target.fromOid;
    const t = target;

    if (isWorkingCopy) {
      void Promise.all([
        ipc.diffFileText(repoPath, t.path, null, false),
        ipc.diffFileText(repoPath, t.path, null, true),
      ])
        .then(([unstaged, nextStaged]) => {
          if (cancelled || seq !== textSeq.current) return;
          setTexts({ key, unstaged, staged: nextStaged, commit: null });
        })
        .catch(() => {
          if (cancelled || seq !== textSeq.current) return;
          setTexts({ key, unstaged: null, staged: null, commit: null });
        });
      return () => {
        cancelled = true;
      };
    }

    const rev = t.oid ?? t.toOid ?? null;
    void ipc
      .diffFileText(repoPath, t.path, rev, t.staged ?? false)
      .then((text) => {
        if (cancelled || seq !== textSeq.current) return;
        setTexts({ key, unstaged: null, staged: null, commit: text });
      })
      .catch(() => {
        if (cancelled || seq !== textSeq.current) return;
        setTexts({ key, unstaged: null, staged: null, commit: null });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshKey, repoPath, filePath, oid, fromOid, toOid, staged]);

  const textForPaint = texts && painted && texts.key === painted.key ? texts : null;

  // Both sides present: whole-file fill happens after combine, not per side
  // (each side expanded alone would paint the file twice).
  const bothWorkingSides = !!(painted?.workingCopy && painted.unstaged && painted.staged);
  const sideWhole = wholeFile && !bothWorkingSides;

  const commitExp = useExpandedDiff(
    painted && !painted.workingCopy ? painted.commit : null,
    textForPaint?.commit ?? null,
    wholeFile,
  );
  const unstagedExp = useExpandedDiff(
    painted?.workingCopy ? painted.unstaged : null,
    textForPaint?.unstaged ?? null,
    sideWhole,
  );
  const stagedExp = useExpandedDiff(
    painted?.workingCopy ? painted.staged : null,
    textForPaint?.staged ?? null,
    sideWhole,
  );

  const mixed = !!painted?.workingCopy && !!unstagedExp.shown && !!stagedExp.shown;
  const preferStaged = !!target?.staged;

  const primaryExp = painted?.workingCopy
    ? preferStaged
      ? stagedExp.shown
        ? stagedExp
        : unstagedExp
      : unstagedExp.shown
        ? unstagedExp
        : stagedExp
    : commitExp;

  const primaryOriginal = painted?.workingCopy
    ? preferStaged
      ? (painted.staged ?? painted.unstaged)
      : (painted.unstaged ?? painted.staged)
    : (painted?.commit ?? null);

  const sides = painted?.workingCopy
    ? {
        unstaged: {
          original: painted.unstaged,
          shown: unstagedExp.shown,
          expand: unstagedExp.expand,
          expandable: unstagedExp.expandable,
          lineCount: unstagedExp.lineCount,
          lines: unstagedExp.lines,
        },
        staged: {
          original: painted.staged,
          shown: stagedExp.shown,
          expand: stagedExp.expand,
          expandable: stagedExp.expandable,
          lineCount: stagedExp.lineCount,
          lines: stagedExp.lines,
        },
      }
    : null;

  return {
    loading,
    error,
    reload: () => setReloadToken((n) => n + 1),
    shown: primaryExp.shown,
    original: primaryOriginal,
    expand: primaryExp.expand,
    expandable: painted?.workingCopy
      ? unstagedExp.expandable || stagedExp.expandable
      : commitExp.expandable,
    lineCount: primaryExp.lineCount,
    mixed,
    sides,
  };
}
