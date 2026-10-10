import { type RefObject, useLayoutEffect, useState } from 'react';
import { useUi } from '@/features/ui/store';
import { resolveDiffView } from '../model/diffLayout';

export function useDiffView(pane?: RefObject<HTMLDivElement>) {
  const preference = useUi((state) => state.diffView);
  const [width, setWidth] = useState(0);
  // A loading or folded pane can attach its ref after the initial render.
  useLayoutEffect(() => {
    if (preference !== 'auto') return;
    const element = pane?.current;
    if (!element) return;
    const update = () => setWidth(element.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  });
  return resolveDiffView(preference, width);
}
