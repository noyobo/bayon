import type { FileDiff } from '@bayon/core';
import { foldUnchangedDiff } from '@bayon/core/diff/foldUnchanged';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canExpandDiff,
  type ExpansionKind,
  expandTextDiffHunk,
  expandWholeTextDiff,
  splitFileLines,
} from '../model/textDiffExpansion';

const expansionSessions = new WeakMap<FileDiff, { fileText: string; shown: FileDiff }>();

export function expandedSessionText(original: FileDiff | null): string | null {
  return original ? (expansionSessions.get(original)?.fileText ?? null) : null;
}

export function useExpandedDiff(
  original: FileDiff | null,
  fileText: string | null,
  wholeFile: boolean,
) {
  const expandable = canExpandDiff(original, fileText);
  const base = useMemo(
    () => (original && !wholeFile && expandable ? foldUnchangedDiff(original) : original),
    [original, wholeFile, expandable],
  );
  const source = useRef(base);
  const saved = original ? expansionSessions.get(original) : undefined;
  const restored = saved?.fileText === fileText ? saved?.shown : null;
  const [live, setLive] = useState(restored ?? base);
  useEffect(() => {
    source.current = base;
    setLive(restored ?? base);
  }, [base]);

  const lines = useMemo(() => (fileText == null ? null : splitFileLines(fileText)), [fileText]);

  // Whole-file fill is derived immediately, including the first render of a
  // refreshed original. Waiting for the source effect would paint folded hunks.
  const shown = useMemo(
    () =>
      wholeFile && expandable && original && lines
        ? expandWholeTextDiff(original, lines)
        : !base || source.current !== base
          ? base
          : (live ?? base),
    [wholeFile, expandable, original, lines, base, live],
  );

  const expand = useCallback(
    (hunkIndex: number, kind: ExpansionKind) => {
      const current = source.current === base ? live : base;
      if (!lines || !current) return;
      const next = expandTextDiffHunk(current, hunkIndex, kind, lines);
      if (next) {
        if (original && fileText != null)
          expansionSessions.set(original, { fileText, shown: next });
        setLive(next);
      }
    },
    [base, live, lines, original, fileText],
  );

  return { shown, expand, expandable, lineCount: lines?.length ?? null, lines };
}
