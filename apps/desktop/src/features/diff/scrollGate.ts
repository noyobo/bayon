import { useEffect, useState } from 'react';

/** Quiet period after the last scroll event before grammars run again. */
export const DIFF_SCROLL_SETTLE_MS = 120;

let scrolling = false;
let timer = 0;
let onSettle: (() => void) | null = null;

/** True while a diff or blame scroller is moving. Paint must not tokenize a cache miss. */
export function isDiffScrolling(): boolean {
  return scrolling;
}

/**
 * WebKit pays the TextMate grammar on the main thread. A fast scroll that tokenizes
 * each new row drops frames there; Chromium usually keeps up. Cache hits still paint.
 * `settle` runs after the scroller has been still, with scrolling already cleared.
 */
export function bindDiffScroll(el: HTMLElement, settle: () => void): () => void {
  onSettle = settle;
  const mark = () => {
    scrolling = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      scrolling = false;
      onSettle?.();
    }, DIFF_SCROLL_SETTLE_MS);
  };
  el.addEventListener('scroll', mark, { capture: true, passive: true });
  return () => {
    el.removeEventListener('scroll', mark, true);
    window.clearTimeout(timer);
    timer = 0;
    scrolling = false;
    if (onSettle === settle) onSettle = null;
  };
}

/** Bumps once each time scrolling settles, so visible rows re-render and color in. */
export function useDiffScrollGate(scrollRef: { readonly current: HTMLElement | null }): number {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    return bindDiffScroll(el, () => setEpoch((n) => n + 1));
  }, [scrollRef]);
  return epoch;
}
