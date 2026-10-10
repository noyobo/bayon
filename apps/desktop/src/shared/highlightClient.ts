import { type HighlightInput, type HighlightResult, highlightLines, listen } from '@/core/ipc';
import { logger, stringifyLogValue } from '@/core/logger';
import type { HighlightRun } from './highlight';

export interface HighlightChunk {
  token: number;
  generation: number;
  from: number;
  lines: HighlightRun[][];
}

const subscribers = new Set<(chunk: HighlightChunk) => void>();
let registration: Promise<void> | null = null;
let nativeStop: (() => void) | null = null;

/** One native subscription for all simultaneous views. Each lease releases once. */
function subscribe(callback: (chunk: HighlightChunk) => void) {
  subscribers.add(callback);
  if (!registration) {
    registration = listen('highlight-chunk', (payload) => {
      for (const subscriber of subscribers) subscriber(payload as HighlightChunk);
    })
      .then((stop) => {
        nativeStop = stop;
        if (subscribers.size === 0) {
          nativeStop();
          nativeStop = null;
          registration = null;
        }
      })
      .catch((error) => {
        registration = null;
        throw error;
      });
  }
  const ready = registration;
  let released = false;
  return {
    ready,
    release() {
      if (released) return;
      released = true;
      subscribers.delete(callback);
      if (subscribers.size === 0 && nativeStop) {
        nativeStop();
        nativeStop = null;
        registration = null;
      }
    },
  };
}

/** Own listener/request lifetime together. Cancelling also releases the listener,
 * and a late registration can never submit an obsolete request. */
export function startHighlightJob(options: {
  token: number;
  generation: number;
  lines: HighlightInput[];
  onChunk?: (chunk: HighlightChunk) => void;
  onComplete: (result: HighlightResult) => void;
}): () => void {
  let cancelled = false;
  const lease = options.onChunk
    ? subscribe((chunk) => {
        if (
          !cancelled &&
          chunk.token === options.token &&
          chunk.generation === options.generation
        ) {
          options.onChunk?.(chunk);
        }
      })
    : null;
  void (async () => {
    try {
      if (lease) {
        try {
          await lease.ready;
        } catch (error) {
          // Classification can still succeed without progressive events.
          void logger.warn('syntax-highlight listener unavailable', {
            error: stringifyLogValue(error),
          });
        }
      }
      if (cancelled) return;
      const result = await highlightLines(options.token, options.generation, options.lines);
      if (!cancelled && result && !result.cancelled) options.onComplete(result);
    } catch (error) {
      if (!cancelled)
        void logger.warn('syntax-highlight request failed', { error: stringifyLogValue(error) });
    } finally {
      lease?.release();
    }
  })();
  return () => {
    cancelled = true;
    lease?.release();
  };
}
