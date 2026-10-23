import type { FileDiff } from '@bayon/core';
import { type RefObject, useCallback, useLayoutEffect, useState } from 'react';
import { useUi } from '@/features/ui/store';
import { isOneSidedDiff, resolveDiffView } from '../model/diffLayout';

function usePaneWidth(pane?: RefObject<HTMLDivElement>, active = true) {
  const [width, setWidth] = useState(0);
  // A loading or folded pane can attach its ref after the initial render.
  useLayoutEffect(() => {
    if (!active) return;
    const element = pane?.current;
    if (!element) return;
    const update = () => setWidth(element.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  });
  return width;
}

export function useDiffView(
  pane?: RefObject<HTMLDivElement>,
  diff?: Pick<FileDiff, 'status'> | null,
) {
  const preference = useUi((state) => state.diffView);
  const width = usePaneWidth(pane, preference === 'auto');
  return resolveDiffView(preference, width, isOneSidedDiff(diff));
}

/** One resolver for a stack of files: offsets, painters and rows must agree per file. */
export function useDiffViewResolver(pane?: RefObject<HTMLDivElement>) {
  const preference = useUi((state) => state.diffView);
  const width = usePaneWidth(pane, preference === 'auto');
  return useCallback(
    (diff?: Pick<FileDiff, 'status'> | null) =>
      resolveDiffView(preference, width, isOneSidedDiff(diff)),
    [preference, width],
  );
}
