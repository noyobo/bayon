import { useEffect, useRef, useState } from 'react';
import { logger } from '@/core/logger';
import { scheduleAfterPaint } from '@/shared/afterPaint';
import { diffPerfSubject } from './diffPerf';

/** One observer for file shells; only nearby sections acquire a document and a painter. */
export function useMultiDiffWindow(
  rootRef: React.RefObject<HTMLDivElement>,
  count: number,
  selected: number,
  identity: string,
  closed: ReadonlySet<number>,
  read: (index: number) => Promise<unknown>,
) {
  const [nearby, setNearby] = useState<Set<number>>(() => new Set([0]));
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    setNearby(new Set([selected]));
    const inside = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const index = Number((entry.target as HTMLElement).dataset.multiIndex);
          if (entry.isIntersecting) inside.add(index);
          else inside.delete(index);
        }
        setNearby(new Set(inside));
      },
      { root, rootMargin: `${root.clientHeight}px 0px` },
    );
    for (const section of root.querySelectorAll('[data-multi-index]')) observer.observe(section);
    return () => observer.disconnect();
  }, [rootRef, count, identity]);
  const active = new Set(
    [...nearby, selected].filter((index) => index < count && !closed.has(index)),
  );
  const activeKey = [...active].sort((a, b) => a - b).join(',');
  useEffect(() => {
    let cancelled = false;
    const candidates = [...active].sort((a, b) =>
      a === selected ? -1 : b === selected ? 1 : a - b,
    );
    let next = 0;
    const cancel = scheduleAfterPaint(() => {
      const worker = async () => {
        while (!cancelled && next < candidates.length) {
          const index = candidates[next++];
          try {
            await readRef.current(index);
          } catch {
            /* Per-file errors remain retryable. */
          }
        }
      };
      void worker();
      void worker();
      void logger.perf('multi.window', {
        ...diffPerfSubject(identity, ''),
        mountedFiles: candidates.length,
        listedFiles: count,
      });
    });
    return () => {
      cancelled = true;
      cancel();
    };
    // Geometry identifies the batch; the reader uses the current review adapter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, selected, identity]);
  return active;
}
