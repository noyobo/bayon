import { useEffect } from 'react';
import { logger } from '@/core/logger';

/** The logger sanitizes the path field to the repository basename. */
export function diffPerfSubject(readingKey: string | undefined, file: string) {
  if (readingKey) {
    try {
      const [path, view, , oid, fromOid, toOid] = JSON.parse(readingKey);
      return { path, view, file, oid, fromOid, toOid };
    } catch {
      // An absent or legacy identity still has a useful file measurement.
    }
  }
  return { file };
}
/** Observe only the first three seconds after a file target changes. */
export function useDiffFrameProbe(readingKey: string, file: string) {
  useEffect(() => {
    const started = performance.now();
    let previous = started;
    let wasVisible = document.visibilityState === 'visible';
    let frame = 0;
    const tick = () => {
      const now = performance.now();
      const gap = now - previous;
      const visible = document.visibilityState === 'visible';
      if (wasVisible && visible && gap >= 100) {
        void logger.perf('diff.frame-gap', {
          ...diffPerfSubject(readingKey, file),
          gap_ms: Math.round(gap),
          since_target_ms: Math.round(now - started),
        });
      }
      previous = now;
      wasVisible = visible;
      if (now - started < 3000) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [readingKey, file]);
}
