import { useSyncExternalStore } from 'react';

/**
 * How often the shared clock re-reads the wall clock.
 *
 * The finest `compactTime` bucket is 60 seconds, so a tick this short caps how
 * stale a label can be at half a bucket: a row never claims `just now` for more
 * than 30 seconds past the minute it became a minute old.
 */
export const RELATIVE_CLOCK_TICK_MS = 30_000;

export interface RelativeClock {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => number;
  /** Re-read the clock and notify subscribers (window focus, wake, tests). */
  publish: () => void;
}

/**
 * One timer for every relative label in the app.
 *
 * A per-component `setInterval` would leave the graph with one timer per visible
 * row, each on its own phase. This store starts its timer on the first
 * subscriber and stops it on the last, so the boot path never pays for a clock
 * that nothing is showing.
 */
export function createRelativeClock({
  tickMs = RELATIVE_CLOCK_TICK_MS,
  read = () => Date.now(),
}: {
  tickMs?: number;
  read?: () => number;
} = {}): RelativeClock {
  let snapshot: number | null = null;
  let timer: number | null = null;
  const listeners = new Set<() => void>();

  const publish = () => {
    snapshot = read();
    for (const listener of listeners) listener();
  };

  function startTimer() {
    if (timer !== null) return;
    timer = window.setInterval(publish, tickMs);
  }

  function stopTimer() {
    if (timer === null) return;
    window.clearInterval(timer);
    timer = null;
  }

  // Timers do not fire on schedule while the app is hidden or the machine is
  // asleep, so a label would survive the night. Re-read on the way back in.
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      stopTimer();
      return;
    }
    publish();
    startTimer();
  };

  const subscribe = (listener: () => void) => {
    if (snapshot === null) snapshot = read();
    listeners.add(listener);
    if (listeners.size === 1) {
      startTimer();
      window.addEventListener('focus', publish);
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      stopTimer();
      window.removeEventListener('focus', publish);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  };

  const getSnapshot = () => {
    if (snapshot === null) snapshot = read();
    return snapshot;
  };

  return { subscribe, getSnapshot, publish };
}

/** The app-wide clock every `RelativeTime` reads. */
export const relativeClock = createRelativeClock();

/** Shared wall clock in milliseconds; re-renders the caller on every tick. */
export function useNow(): number {
  return useSyncExternalStore(relativeClock.subscribe, relativeClock.getSnapshot);
}
