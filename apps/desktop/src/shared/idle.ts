import { useEffect, useState } from 'react';

/**
 * Run `fn` once the webview is done with the frames that matter. `timeout` caps how
 * long a busy boot can starve it. Returns a canceller.
 */
export function whenIdle(fn: () => void, timeout = 500): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(fn, { timeout });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(fn, 1);
  return () => clearTimeout(id);
}

/** False on the first commit, true once the frame that carried it is off the critical path. */
export function useAfterPaint(): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => whenIdle(() => setPainted(true)), []);
  return painted;
}
