import { startTransition, useEffect, useRef } from 'react';
import { scheduleAfterPaint } from '@/shared/afterPaint';

/** Idle delay before File view / Inspector trails the list cursor (ADR-0008 / ADR-0019). */
export const FILE_VIEW_FOLLOW_MS = 80;

export type FileViewFollowMode = 'now' | 'idle';

/** 'now' on the first or last row. Further repeats do not move the cursor. */
export function fileViewFollowMode(canMoveFurther: boolean): FileViewFollowMode {
  return canMoveFurther ? 'idle' : 'now';
}

export function createFileViewFollower(
  schedule: (fn: () => void, ms: number) => number = (fn, ms) => window.setTimeout(fn, ms),
  cancel: (id: number) => void = (id) => window.clearTimeout(id),
  delay = FILE_VIEW_FOLLOW_MS,
  settle: (run: () => void) => () => void = (run) => {
    run();
    return () => {};
  },
) {
  let timer: number | null = null;
  let cancelSettle: (() => void) | null = null;
  return {
    follow(run: () => void, mode: FileViewFollowMode) {
      cancelSettle?.();
      cancelSettle = null;
      if (timer != null) {
        cancel(timer);
        timer = null;
      }
      if (mode === 'now') {
        cancelSettle = settle(run);
        return;
      }
      timer = schedule(() => {
        timer = null;
        cancelSettle = settle(run);
      }, delay);
    },
    dispose() {
      cancelSettle?.();
      cancelSettle = null;
      if (timer != null) {
        cancel(timer);
        timer = null;
      }
    },
  };
}

export function useFileViewFollow() {
  const follower = useRef<ReturnType<typeof createFileViewFollower> | null>(null);
  if (!follower.current)
    follower.current = createFileViewFollower(undefined, undefined, undefined, scheduleAfterPaint);
  useEffect(() => () => follower.current?.dispose(), []);
  return (run: () => void, mode: FileViewFollowMode) => {
    follower.current?.follow(() => {
      if (mode === 'idle') startTransition(run);
      else run();
    }, mode);
  };
}
