import { useLayoutEffect } from 'react';

const scrollPositions = new Map<string, { top: number; left: number }>();

/** Session-only reading state, scoped to a repository, view, file and revision. */
export function useViewScrollPosition(
  key: string,
  ref: React.RefObject<HTMLDivElement | null>,
  ready: boolean,
) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!ready || !root) return;
    const saved = scrollPositions.get(key);
    if (saved) {
      root.scrollTop = saved.top;
      root.scrollLeft = saved.left;
    }
    const remember = () => {
      scrollPositions.delete(key);
      scrollPositions.set(key, { top: root.scrollTop, left: root.scrollLeft });
      if (scrollPositions.size > 100) scrollPositions.delete(scrollPositions.keys().next().value!);
    };
    root.addEventListener('scroll', remember, { passive: true });
    return () => root.removeEventListener('scroll', remember);
  }, [key, ref, ready]);
}
