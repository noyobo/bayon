import { useEffect, useRef, useState } from 'react';
import {
  type DesktopHighlightLine,
  type HighlightRun,
  highlightBatchTooLarge,
  highlightInvokeParts,
  highlightParseText,
  isDesktop,
  rememberLineRuns,
  reuseHighlightRuns,
  sliceClassifyRequest,
  uncoveredSpan,
} from '@/shared/highlight';
import { startHighlightJob } from './highlightClient';

// Native cancellation identities survive a webview reload; each JS session gets
// a distinct namespace. Prefix and horizontal requests have separate identities.
let nextToken = Math.floor(Math.random() * 2 ** 48);

function useHighlightToken(): number {
  const ref = useRef(0);
  if (ref.current === 0) ref.current = nextToken++;
  return ref.current;
}

/** Only write uncovered ranges. Cached chunks need neither a WeakMap rewrite nor
 * a React update; prepend/edit invalidation clears coverage before reaching here. */
function storeRuns(
  lines: readonly DesktopHighlightLine[],
  runs: HighlightRun[][],
  froms: readonly number[],
  widths: readonly number[],
): boolean {
  const keys: object[] = [];
  const missing: HighlightRun[][] = [];
  const starts: number[] = [];
  const sizes: number[] = [];
  lines.forEach((line, index) => {
    const row = runs[index];
    const from = froms[index] ?? 0;
    const width = widths[index] ?? 0;
    if (!row || width === 0 || uncoveredSpan(line.key, from, from + width) == null) return;
    keys.push(line.key);
    missing.push(row);
    starts.push(from);
    sizes.push(width);
  });
  if (keys.length === 0) return false;
  rememberLineRuns(keys, missing, { froms: starts, widths: sizes });
  return true;
}

/** Shared native policy for Diff, Blame and Conflict. Syntax coverage is separate
 * from layout, and progressive paints coalesce within a frame. */
export function useDesktopHighlight(
  lines: readonly DesktopHighlightLine[] | null,
  charWindow: { from: number; to: number },
  visible: readonly number[],
  progressive = true,
): number {
  'use no memo';
  const prefixToken = useHighlightToken();
  const sliceToken = useHighlightToken();
  const prefixGeneration = useRef(0);
  const sliceGeneration = useRef(0);
  const previousLines = useRef<readonly DesktopHighlightLine[] | null>(null);
  const [epoch, setEpoch] = useState(0);
  const visibleKey = visible.join(',');
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  // Prepare before child paint, including Blame/Conflict replacing line objects.
  // Diff also carries its previous paint across virtual-list remounts upstream.
  if (lines && previousLines.current && lines !== previousLines.current) {
    reuseHighlightRuns(previousLines.current, lines);
  }
  previousLines.current = lines;

  useEffect(() => {
    if (!isDesktop() || !lines || highlightBatchTooLarge(lines)) return;
    const pending = lines.some((line) => {
      const width = highlightParseText(line.text).length;
      return width > 0 && uncoveredSpan(line.key, 0, width) != null;
    });
    if (!pending) return;
    const gen = ++prefixGeneration.current;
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
    let frame = 0;
    let changed = false;
    const cancel = startHighlightJob({
      token: prefixToken,
      generation: gen,
      lines: request,
      onChunk(chunk) {
        const slice = lines.slice(chunk.from, chunk.from + chunk.lines.length);
        const wrote = storeRuns(
          slice,
          chunk.lines,
          chunk.lines.map(() => 0),
          request
            .slice(chunk.from, chunk.from + chunk.lines.length)
            .map((line) => line.text.length),
        );
        const affectsViewport = visibleRef.current.some(
          (index) => index >= chunk.from && index < chunk.from + chunk.lines.length,
        );
        changed ||= wrote && affectsViewport;
        if (wrote && affectsViewport && progressive && frame === 0) {
          frame = requestAnimationFrame(() => {
            frame = 0;
            changed = false;
            setEpoch((n) => n + 1);
          });
        }
      },
      onComplete(batch) {
        const pendingVisible = visibleRef.current.some((index) => {
          const line = lines[index];
          const width = request[index]?.text.length ?? 0;
          return !!line && width > 0 && uncoveredSpan(line.key, 0, width) != null;
        });
        changed =
          (storeRuns(
            lines,
            batch.lines,
            request.map(() => 0),
            request.map((line) => line.text.length),
          ) &&
            pendingVisible) ||
          changed;
        if (frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
        if (changed) setEpoch((n) => n + 1);
      },
    });
    return () => {
      cancel();
      if (frame) cancelAnimationFrame(frame);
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
    return startHighlightJob({
      token: sliceToken,
      generation: gen,
      lines: spans.map((span) => ({
        text: span.text,
        language: lines[span.index]?.language ?? null,
        kind: lines[span.index]?.kind ?? 'context',
        fresh: span.fresh,
      })),
      onComplete(batch) {
        const changed = storeRuns(
          spans.map((span) => lines[span.index]!),
          batch.lines,
          spans.map((span) => span.from),
          spans.map((span) => span.text.length),
        );
        if (changed) setEpoch((n) => n + 1);
      },
    });
  }, [lines, charWindow.from, charWindow.to, visibleKey, sliceToken]);

  return epoch;
}
