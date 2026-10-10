import type { FileDiff } from '@bayon/core';
import { foldUnchangedDiff } from '@bayon/core/diff/foldUnchanged';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  canExpandDiff,
  type ExpansionKind,
  expandTextDiffHunk,
  expandWholeTextDiff,
  splitFileLines,
} from '../model/textDiffExpansion';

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
  const [live, setLive] = useState(base);
  useEffect(() => {
    source.current = base;
    setLive(base);
  }, [base]);

  const lines = fileText == null ? null : splitFileLines(fileText);

  // Whole-file fill is derived immediately, including the first render of a
  // refreshed original. Waiting for the source effect would paint folded hunks.
  const shown =
    wholeFile && expandable && original && lines
      ? expandWholeTextDiff(original, lines)
      : !base || source.current !== base
        ? base
        : (live ?? base);

  const expand = (hunkIndex: number, kind: ExpansionKind) => {
    const current = source.current === base ? live : base;
    if (!lines || !current) return;
    const next = expandTextDiffHunk(current, hunkIndex, kind, lines);
    if (next) setLive(next);
  };

  return { shown, expand, expandable, lineCount: lines?.length ?? null, lines };
}
