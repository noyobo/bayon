import type { FileDiff } from '@bayon/core';
import { isAudioDiff, isFontDiff, isPdfDiff, isVideoDiff } from '@bayon/core';
import { foldUnchangedDiff } from '@bayon/core/diff/foldUnchanged';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import type { FileViewTarget } from '@/features/ui/workspace';
import { canExpandDiff, couldExpandDiff, type ExpansionKind } from '../model/textDiffExpansion';
import { expandedSessionText, useExpandedDiff } from './useExpandedDiff';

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
  paintTarget: FileViewTarget | null;
  loading: boolean;
  /** Retained paint cannot supply mutation coordinates until the current request settles. */
  actionsReady: boolean;
  error: string | null;
  reload: () => void;
  shown: FileDiff | null;
  original: FileDiff | null;
  expand: (hunkIndex: number, kind: ExpansionKind) => void;
  expandable: boolean;
  lineCount: number | null;
  /** New-side file text for the painted diff. Null until it loads. */
  lines: string[] | null;
  mixed: boolean;
  sides: { unstaged: DiffDocumentSide; staged: DiffDocumentSide } | null;
}

function nonemptyDiff(diff: FileDiff | null): FileDiff | null {
  if (!diff) return null;
  // Media previews (image/PDF/font/audio/video) carry no hunks and no
  // additions/deletions, so the empty-diff guard must not drop them — the
  // viewer branches on the media flags, not on hunk content.
  const hasMedia = isAudioDiff(diff) || isVideoDiff(diff) || isPdfDiff(diff) || isFontDiff(diff);
  if (
    diff.hunks.length === 0 &&
    diff.additions === 0 &&
    diff.deletions === 0 &&
    !diff.isBinary &&
    !diff.isImage &&
    !hasMedia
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
  refreshKey: string,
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
    refreshKey,
  ].join('|');
}

/**
 * Diff document — load + file text + Expand for one FileViewTarget.
 * Keeps the previous FileDiff on screen until the next one arrives.
 * Never clears text as a remount signal; Expand only uses text whose key matches the painted Diff.
 * `text: 'lazy'` skips the diff fetch and waits to read file text until the first Expand.
 */
export function useDiffDocument({
  repoPath,
  target,
  wholeFile,
  ignoreWhitespace = false,
  refreshKey = '',
  enabled = true,
  text = 'eager',
  source = null,
  workingSelection = false,
}: {
  repoPath: string;
  target: FileViewTarget | null;
  wholeFile: boolean;
  ignoreWhitespace?: boolean;
  /** Extra invalidation (e.g. Working copy status signature). */
  refreshKey?: string;
  enabled?: boolean;
  /** Eager reads file text with the diff. Lazy waits for the first Expand. */
  text?: 'eager' | 'lazy';
  /** Already-painted FileDiff for lazy text. The document does not fetch it again. */
  source?: FileDiff | null;
  /** Desktop-style working diff compares HEAD with the complete worktree. */
  workingSelection?: boolean;
}): DiffDocument {
  const lazy = text === 'lazy';
  const contextNeedsText = useMemo(
    () => !!source && foldUnchangedDiff(source) !== source,
    [source],
  );
  const [reloadToken, setReloadToken] = useState(0);
  const [loading, setLoading] = useState(!lazy);
  const [error, setError] = useState<string | null>(null);
  const [painted, setPainted] = useState<{
    key: string;
    target: FileViewTarget;
    text?: string | null;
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
  const retainedTexts = useRef<typeof texts>(null);

  const key =
    enabled && repoPath && target
      ? documentKey(
          repoPath,
          target,
          reloadToken,
          ignoreWhitespace,
          `${refreshKey}|${workingSelection}`,
        )
      : null;
  const filePath = target?.path ?? '';
  const oid = target?.oid;
  const fromOid = target?.fromOid;
  const toOid = target?.toOid;
  const oldPath = target?.oldPath ?? null;
  const staged = target?.staged ?? false;

  useEffect(() => {
    if (lazy) return;
    if (!key || !target) {
      setPainted(null);
      setTexts(null);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    const seq = ++requestSeq.current;
    const started = performance.now();
    const perfSubject = {
      path: repoPath,
      file: target.path,
      oid: target.oid,
      fromOid: target.fromOid,
      toOid: target.toOid,
      requestSeq: seq,
      ignoreWhitespace,
      wholeFile,
    };
    void logger.perf('diff.load-start', { ...perfSubject, at_ms: Math.round(started) });
    setLoading(true);
    const isWorkingCopy = target.oid === undefined && !target.fromOid;
    const isRange = !!(target.fromOid && target.toOid);
    const t = target;

    const run = async () => {
      let failed = false;
      try {
        if (isWorkingCopy && workingSelection) {
          const [next, text] = await Promise.all([
            ipc.commitSelectionDiff(repoPath, t.path, ignoreWhitespace).then(nonemptyDiff),
            ipc.commitSelectionText(repoPath, t.path).catch(() => null),
          ]);
          if (cancelled || seq !== requestSeq.current) return;
          setPainted({
            key,
            target: t,
            workingCopy: false,
            unstaged: null,
            staged: null,
            commit: next,
          });
          setTexts({ key, unstaged: null, staged: null, commit: text });
        } else if (isWorkingCopy) {
          const nextTexts = Promise.all([
            ipc.diffFileText(repoPath, t.path, null, false),
            ipc.diffFileText(repoPath, t.path, null, true),
          ]).catch(() => [null, null] as const);
          const [unstaged, nextStaged] = await Promise.all([
            ipc.diffFile(repoPath, t.path, false, undefined, ignoreWhitespace).then(nonemptyDiff),
            ipc.diffFile(repoPath, t.path, true, undefined, ignoreWhitespace).then(nonemptyDiff),
          ]);
          // Refresh the diff and its text together. Whole-file fill must not
          // combine a new index diff with the previous index's line count/text.
          // The first open still paints the diff before file text is available.
          const readyTexts = painted?.workingCopy ? await nextTexts : null;
          if (cancelled || seq !== requestSeq.current) return;
          setPainted({
            key,
            target: t,
            workingCopy: true,
            unstaged,
            staged: nextStaged,
            commit: null,
          });
          const publishTexts = ([unstagedText, stagedText]: readonly [
            string | null,
            string | null,
          ]) => {
            if (cancelled || seq !== requestSeq.current) return;
            setTexts({ key, unstaged: unstagedText, staged: stagedText, commit: null });
          };
          if (readyTexts) publishTexts(readyTexts);
          else void nextTexts.then(publishTexts);
        } else {
          const nextText = ipc
            .diffFileText(repoPath, t.path, t.oid ?? t.toOid ?? null, t.staged ?? false)
            .catch(() => null);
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
          const text = await nextText;
          if (cancelled || seq !== requestSeq.current) return;
          void logger.perf('diff.snapshot-ready', {
            ...perfSubject,
            at_ms: Math.round(performance.now()),
            duration_ms: Math.round(performance.now() - started),
            textReady: text !== null,
          });
          startTransition(() => {
            setPainted({
              key,
              target: t,
              text,
              workingCopy: false,
              unstaged: null,
              staged: null,
              commit: next,
            });
            setLoading(false);
            setError(null);
          });
        }
        if (cancelled || seq !== requestSeq.current) return;
        if (isWorkingCopy) setError(null);
      } catch (err) {
        failed = true;
        if (!cancelled && seq === requestSeq.current) {
          setError(String((err as { message?: string }).message ?? err));
          setPainted({
            key,
            target: t,
            workingCopy: isWorkingCopy,
            unstaged: null,
            staged: null,
            commit: null,
          });
        }
      } finally {
        void logger.perf('diff.load-end', {
          ...perfSubject,
          at_ms: Math.round(performance.now()),
          duration_ms: Math.round(performance.now() - started),
          cancelled: cancelled || seq !== requestSeq.current,
          failed,
        });
        if (!cancelled && seq === requestSeq.current && (isWorkingCopy || failed))
          setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
    // refreshKey invalidates Working copy after stage/discard
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    key,
    refreshKey,
    repoPath,
    filePath,
    oid,
    fromOid,
    toOid,
    oldPath,
    staged,
    ignoreWhitespace,
    lazy,
  ]);

  const resolved = lazy
    ? source && key
      ? {
          key,
          target,
          workingCopy: false as const,
          unstaged: null,
          staged: null,
          commit: source,
          text: undefined,
        }
      : null
    : painted;

  if (texts && resolved && texts.key === resolved.key) retainedTexts.current = texts;
  const retainedTextForPaint =
    retainedTexts.current && resolved && retainedTexts.current.key === resolved.key
      ? retainedTexts.current
      : lazy && resolved
        ? { key: resolved.key, unstaged: null, staged: null, commit: expandedSessionText(source) }
        : null;
  const textForPaint =
    resolved?.text !== undefined
      ? { key: resolved.key, unstaged: null, staged: null, commit: resolved.text }
      : retainedTextForPaint;

  // Both sides present: whole-file fill happens after combine, not per side
  // (each side expanded alone would paint the file twice).
  const bothWorkingSides = !!(resolved?.workingCopy && resolved.unstaged && resolved.staged);
  const sideWhole = wholeFile && !bothWorkingSides;

  const commitExp = useExpandedDiff(
    resolved && !resolved.workingCopy ? resolved.commit : null,
    textForPaint?.commit ?? null,
    wholeFile,
  );
  const unstagedExp = useExpandedDiff(
    resolved?.workingCopy ? resolved.unstaged : null,
    textForPaint?.unstaged ?? null,
    sideWhole,
  );
  const stagedExp = useExpandedDiff(
    resolved?.workingCopy ? resolved.staged : null,
    textForPaint?.staged ?? null,
    sideWhole,
  );

  const mixed = !!resolved?.workingCopy && !!unstagedExp.shown && !!stagedExp.shown;
  const preferStaged = !!resolved?.target?.staged;

  const primaryExp = resolved?.workingCopy
    ? preferStaged
      ? stagedExp.shown
        ? stagedExp
        : unstagedExp
      : unstagedExp.shown
        ? unstagedExp
        : stagedExp
    : commitExp;

  const primaryOriginal = resolved?.workingCopy
    ? preferStaged
      ? (resolved.staged ?? resolved.unstaged)
      : (resolved.unstaged ?? resolved.staged)
    : (resolved?.commit ?? null);

  const sides = resolved?.workingCopy
    ? {
        unstaged: {
          original: resolved.unstaged,
          shown: unstagedExp.shown,
          expand: unstagedExp.expand,
          expandable: unstagedExp.expandable,
          lineCount: unstagedExp.lineCount,
          lines: unstagedExp.lines,
        },
        staged: {
          original: resolved.staged,
          shown: stagedExp.shown,
          expand: stagedExp.expand,
          expandable: stagedExp.expandable,
          lineCount: stagedExp.lineCount,
          lines: stagedExp.lines,
        },
      }
    : null;

  const commitText = textForPaint?.commit ?? null;
  const pendingExpand = useRef<{ hunkIndex: number; kind: ExpansionKind } | null>(null);
  const textLoading = useRef(false);
  const keyRef = useRef(key);
  keyRef.current = key;
  const expandImpl = useRef(primaryExp.expand);
  expandImpl.current = primaryExp.expand;

  const loadLazyText = () => {
    if (!lazy || !key || !target || textLoading.current) return;
    textLoading.current = true;
    const seq = ++textSeq.current;
    const captured = key;
    const rev = target.oid ?? target.toOid ?? null;
    void ipc
      .diffFileText(repoPath, target.path, rev, target.staged ?? false)
      .then((value) => {
        if (seq !== textSeq.current || captured !== keyRef.current) {
          pendingExpand.current = null;
          return;
        }
        setTexts({ key: captured, unstaged: null, staged: null, commit: value });
        if (value == null) pendingExpand.current = null;
      })
      .catch(() => {
        if (seq === textSeq.current) pendingExpand.current = null;
      })
      .finally(() => {
        textLoading.current = false;
      });
  };

  useEffect(() => {
    if (!lazy) return;
    const job = pendingExpand.current;
    if (!job || commitText == null) return;
    pendingExpand.current = null;
    if (!canExpandDiff(source, commitText)) return;
    expandImpl.current(job.hunkIndex, job.kind);
  }, [lazy, commitText, source]);

  // Internal context folding needs recoverable text before hiding any lines.
  useEffect(() => {
    if (!lazy || (!wholeFile && !contextNeedsText) || !key || !target) return;
    if (texts?.key === key) return;
    loadLazyText();
  }, [lazy, wholeFile, contextNeedsText, key, texts?.key]);

  const expandHandler = useRef<(hunkIndex: number, kind: ExpansionKind) => void>(() => {});
  expandHandler.current = (hunkIndex: number, kind: ExpansionKind) => {
    if (!lazy) {
      primaryExp.expand(hunkIndex, kind);
      return;
    }
    if (commitText == null) {
      pendingExpand.current = { hunkIndex, kind };
      loadLazyText();
      return;
    }
    if (!canExpandDiff(source, commitText)) return;
    primaryExp.expand(hunkIndex, kind);
  };
  const expand = useCallback(
    (hunkIndex: number, kind: ExpansionKind) => expandHandler.current(hunkIndex, kind),
    [],
  );

  const expandable =
    lazy && commitText == null
      ? couldExpandDiff(source)
      : resolved?.workingCopy
        ? unstagedExp.expandable || stagedExp.expandable
        : commitExp.expandable;

  return {
    paintTarget: resolved?.target ?? null,
    loading,
    actionsReady: !!key && resolved?.key === key && !loading && !error,
    error,
    reload: () => setReloadToken((n) => n + 1),
    shown: primaryExp.shown,
    original: primaryOriginal,
    expand,
    expandable,
    lineCount: primaryExp.lineCount,
    lines: primaryExp.lines,
    mixed,
    sides,
  };
}
