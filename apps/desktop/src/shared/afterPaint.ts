export interface PaintClock {
  frame: (run: () => void) => number;
  cancelFrame: (id: number) => void;
  task: (run: () => void) => number;
  cancelTask: (id: number) => void;
}

const browserClock: PaintClock = {
  frame: (run) => requestAnimationFrame(run),
  cancelFrame: (id) => cancelAnimationFrame(id),
  task: (run) => window.setTimeout(run, 0),
  cancelTask: (id) => window.clearTimeout(id),
};

/** The frame callback precedes paint; a following task gives the cursor a paint opportunity. */
export function scheduleAfterPaint(run: () => void, clock: PaintClock = browserClock): () => void {
  let cancelled = false;
  let task: number | null = null;
  const frame = clock.frame(() => {
    if (cancelled) return;
    task = clock.task(() => {
      if (!cancelled) run();
    });
  });
  return () => {
    cancelled = true;
    clock.cancelFrame(frame);
    if (task !== null) clock.cancelTask(task);
  };
}
