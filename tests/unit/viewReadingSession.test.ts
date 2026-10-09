import { afterEach, describe, expect, it } from 'bun:test';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useViewScrollPosition } from '../../apps/desktop/src/features/file-view/useViewScrollPosition';

afterEach(cleanup);

describe('view reading sessions', () => {
  it('restores a view after returning and keeps repository/revision sessions separate', () => {
    const root = document.createElement('div');
    const ref = { current: root };
    const first = renderHook(() => useViewScrollPosition('repo-a:blame:file:rev-a', ref, true));
    act(() => {
      root.scrollTop = 320;
      root.scrollLeft = 80;
      root.dispatchEvent(new Event('scroll'));
    });
    first.unmount();
    root.scrollTop = 0;
    root.scrollLeft = 0;
    const other = renderHook(() => useViewScrollPosition('repo-b:blame:file:rev-a', ref, true));
    expect(root.scrollTop).toBe(0);
    other.unmount();
    renderHook(() => useViewScrollPosition('repo-a:blame:file:rev-a', ref, true));
    expect(root.scrollTop).toBe(320);
    expect(root.scrollLeft).toBe(80);
  });
  it('waits for content rather than restoring into a loading placeholder', () => {
    const root = document.createElement('div');
    const ref = { current: root };
    const old = renderHook(() => useViewScrollPosition('history-list:ready-test', ref, true));
    act(() => {
      root.scrollTop = 200;
      root.dispatchEvent(new Event('scroll'));
    });
    old.unmount();
    root.scrollTop = 0;
    const next = renderHook(
      ({ ready }) => useViewScrollPosition('history-list:ready-test', ref, ready),
      { initialProps: { ready: false } },
    );
    expect(root.scrollTop).toBe(0);
    next.rerender({ ready: true });
    expect(root.scrollTop).toBe(200);
  });
});
