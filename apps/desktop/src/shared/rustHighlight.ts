import { useEffect, useRef, useState } from 'react';
import { highlightLines, listen } from '@/core/ipc';
import {
  type DesktopHighlightLine,
  type HighlightRun,
  highlightBatchTooLarge,
  highlightInvokeParts,
  highlightParseText,
  isDesktop,
  rememberLineRuns,
  sliceClassifyRequest,
  uncoveredSpan,
} from '@/shared/highlight';

// The native generation registry outlives a webview reload. Each JS session gets
// a distinct namespace so reset generations cannot collide with an earlier view.
let nextToken = Math.floor(Math.random() * 2 ** 48);

interface HighlightChunk {
  token: number;
  generation: number;
  from: number;
  lines: HighlightRun[][];
}

/** Stable id so one diff pane does not cancel another pane's batch. */
function useHighlightToken(): number {
  const ref = useRef(0);
  if (ref.current === 0) ref.current = nextToken++;
  return ref.current;
}

/**
 * One desktop classify for a file view.
 * The prefix walks every line. A wider window fresh-parses only the uncovered
 * columns of the on-screen lines, and does not cancel the prefix.
 */
export function useDesktopHighlight(
  lines: readonly DesktopHighlightLine[] | null,
  charWindow: { from: number; to: number },
  visible: readonly number[],
  /** False paints the whole file (wrap). Chunk updates would re-render every line. */
  progressive = true,
): number {
  const prefixToken = useHighlightToken();
  const sliceToken = useHighlightToken();
  const prefixGeneration = useRef(0);
  const sliceGeneration = useRef(0);
  const [epoch, setEpoch] = useState(0);
  const visibleKey = visible.join(',');

  useEffect(() => {
    if (!isDesktop() || !lines || highlightBatchTooLarge(lines)) return;
    const pending = lines.some((line) => {
      const width = highlightParseText(line.text).length;
      return width > 0 && uncoveredSpan(line.key, 0, width) != null;
    });
    if (!pending) return;
    const gen = ++prefixGeneration.current;
    let cancelled = false;
    const request = lines.map((line) => {
      const parts = highlightInvokeParts(line.text);
      return {
        text: parts.text,
        ...(parts.tail ? { tail: parts.tail } : {}),
        language: line.language,
        kind: line.kind,
        ...(line.fresh ? { fresh: true } : {}),
      };
    });
    void (async () => {
      const stop = await listen('highlight-chunk', (payload) => {
        const chunk = payload as HighlightChunk;
        if (cancelled || chunk.token !== prefixToken || chunk.generation !== gen) return;
        const slice = lines.slice(chunk.from, chunk.from + chunk.lines.length);
        rememberLineRuns(
          slice.map((line) => line.key),
          chunk.lines,
          {
            froms: chunk.lines.map(() => 0),
            widths: request
              .slice(chunk.from, chunk.from + chunk.lines.length)
              .map((line) => line.text.length),
          },
        );
        if (progressive) setEpoch((n) => n + 1);
      });
      try {
        // Registration may finish after this effect has been replaced. An obsolete
        // invoke must not supersede the current native job.
        if (cancelled) return;
        const batch = await highlightLines(prefixToken, gen, request);
        if (cancelled || !batch || batch.cancelled) return;
        rememberLineRuns(
          lines.map((line) => line.key),
          batch.lines,
          {
            froms: request.map(() => 0),
            widths: request.map((line) => line.text.length),
          },
        );
        setEpoch((n) => n + 1);
      } finally {
        stop();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lines, prefixToken, progressive]);

  useEffect(() => {
    if (!isDesktop() || !lines || highlightBatchTooLarge(lines)) return;
    const spans = sliceClassifyRequest(lines, visible, charWindow, (index, from, to) => {
      const key = lines[index]?.key;
      return key ? uncoveredSpan(key, from, to) : null;
    });
    if (spans.length === 0) return;
    const gen = ++sliceGeneration.current;
    let cancelled = false;
    void highlightLines(
      sliceToken,
      gen,
      spans.map((span) => ({
        text: span.text,
        language: lines[span.index]?.language ?? null,
        kind: lines[span.index]?.kind ?? 'context',
        fresh: span.fresh,
      })),
    )
      .then((batch) => {
        if (cancelled || !batch || batch.cancelled) return;
        rememberLineRuns(
          spans.map((span) => lines[span.index].key),
          batch.lines,
          {
            froms: spans.map((span) => span.from),
            widths: spans.map((span) => span.text.length),
          },
        );
        setEpoch((n) => n + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lines, charWindow.from, charWindow.to, visibleKey, sliceToken]);

  return epoch;
}
