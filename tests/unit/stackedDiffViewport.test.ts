import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useDiffVirtualizer } from '../../apps/desktop/src/features/diff/layout/diffVirtual';
import type { FlatRow } from '../../apps/desktop/src/features/diff/model/flatDiff';
import {
  DIFF_STACK_LAYOUT_EVENT,
  stackedViewport,
} from '../../apps/desktop/src/features/diff/multiDiffScroll';

afterEach(cleanup);

describe('continuous diff viewport', () => {
  it('clips the shared viewport to the file and keeps row offsets local', () => {
    expect(stackedViewport(100, 400, 300, 1000)).toEqual({ offset: 0, height: 200 });
    expect(stackedViewport(100, 400, -200, 1000)).toEqual({ offset: 300, height: 400 });
    expect(stackedViewport(100, 400, -200, 350)).toEqual({ offset: 300, height: 50 });
    expect(stackedViewport(100, 400, 500, 1000).height).toBe(0);
    expect(stackedViewport(100, 400, -1000, 500).height).toBe(0);
  });

  it('paints later rows from outer scrolling and repositions after another file folds', () => {
    const root = document.createElement('div');
    const content = document.createElement('div');
    root.append(content);
    document.body.append(root);
    Object.defineProperties(root, { clientHeight: { value: 300 }, clientWidth: { value: 800 } });
    Object.defineProperty(content, 'clientWidth', { value: 800 });
    let contentOffset = 500;
    root.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
    content.getBoundingClientRect = () =>
      ({ top: 100 + contentOffset - root.scrollTop, height: 2000 }) as DOMRect;
    const scroll = spyOn(root, 'scrollTo');
    const rows: FlatRow[] = Array.from({ length: 100 }, (_, index) => ({
      kind: 'line',
      hunkIndex: 0,
      line: {
        kind: 'context',
        content: `Row ${index}`,
        oldLineNo: index + 1,
        newLineNo: index + 1,
      },
    }));
    const rootRef = { current: root };
    const contentRef = { current: content };
    const view = renderHook(() => {
      const virtualizer = useDiffVirtualizer(rows, contentRef, false, 800, rootRef);
      return { items: virtualizer.getVirtualItems(), total: virtualizer.getTotalSize() };
    });
    expect(view.result.current.items).toEqual([]);
    expect(view.result.current.total).toBe(2000);
    act(() => {
      root.scrollTop = 1100;
      root.dispatchEvent(new Event('scroll'));
    });
    expect(view.result.current.items.some((item) => item.index === 30)).toBe(true);
    expect(view.result.current.items.some((item) => item.index === 0)).toBe(false);
    expect(view.result.current.items.length).toBeLessThan(40);
    act(() => {
      contentOffset = 100;
      root.dispatchEvent(new Event(DIFF_STACK_LAYOUT_EVENT));
    });
    expect(view.result.current.items.some((item) => item.index === 50)).toBe(true);
    expect(root.scrollTop).toBe(1100);
    expect(scroll).not.toHaveBeenCalled();
    act(() => {
      root.scrollTop = 2200;
      root.dispatchEvent(new Event('scroll'));
    });
    expect(view.result.current.items).toEqual([]);
    view.unmount();
    scroll.mockRestore();
    root.remove();
  });
});
