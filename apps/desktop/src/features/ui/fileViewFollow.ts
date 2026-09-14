import { startTransition, useCallback, useEffect, useRef } from 'react';

export const FILE_VIEW_FOLLOW_MS = 80;

export type FileViewFollowMode = 'now' | 'idle';

export function createFileViewFollower(
  schedule: (fn: () => void, ms: number) => number = (fn, ms) => window.setTimeout(fn, ms),
  cancel: (id: number) => void = (id) => window.clearTimeout(id),
  delay = FILE_VIEW_FOLLOW_MS,
) {
  let timer: number | null = null;
  return {
    follow(run: () => void, mode: FileViewFollowMode) {
      if (timer != null) {
        cancel(timer);
        timer = null;
      }
      if (mode === 'now') {
        run();
        return;
      }
      timer = schedule(run, delay);
    },
    dispose() {
      if (timer != null) {
        cancel(timer);
        timer = null;
      }
    },
  };
}

export function useFileViewFollow() {
  const follower = useRef<ReturnType<typeof createFileViewFollower> | null>(null);
  if (!follower.current) follower.current = createFileViewFollower();
  useEffect(() => () => follower.current?.dispose(), []);
  return useCallback((run: () => void, mode: FileViewFollowMode) => {
    follower.current?.follow(() => {
      if (mode === 'idle') startTransition(run);
      else run();
    }, mode);
  }, []);
}
