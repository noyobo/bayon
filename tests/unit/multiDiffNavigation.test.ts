import { afterEach, describe, expect, it } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  fileKey,
  useMultiDiffNavigation,
} from '../../apps/desktop/src/features/diff/useMultiDiffNavigation';

const files: FileDiff[] = ['first.ts', 'second.ts'].map((path) => ({
  path,
  oldPath: null,
  status: 'modified',
  additions: 1,
  deletions: 0,
  isBinary: false,
  isImage: false,
  hunks: [],
}));
afterEach(cleanup);

describe('multi diff navigation', () => {
  it('loads change targets across unmounted files before crossing to the next file', async () => {
    const requested: number[] = [];
    const hook = renderHook(() =>
      useMultiDiffNavigation(files, 'lazy-review', false, async (index) => {
        requested.push(index);
        return index === 0 ? [20] : [30];
      }),
    );
    await act(async () => {
      hook.result.current.goChange(1);
      await Promise.resolve();
    });
    expect(hook.result.current.fileIndex).toBe(0);
    await act(async () => {
      hook.result.current.goChange(1);
      await Promise.resolve();
    });
    expect(hook.result.current.fileIndex).toBe(1);
    expect(requested).toEqual([0, 1]);
    expect(hook.result.current.changesComplete).toBe(true);
  });
  it('expands a picked file, respects file boundaries and resets on a different target', () => {
    const hook = renderHook(({ target }) => useMultiDiffNavigation(files, target, false), {
      initialProps: { target: 'repo:commit-a' },
    });
    act(() => hook.result.current.toggleAll());
    expect(hook.result.current.allCollapsed).toBe(true);
    act(() => hook.result.current.jumpTo(1));
    expect(hook.result.current.fileIndex).toBe(1);
    expect(hook.result.current.collapsed.has(fileKey(files[1]!))).toBe(false);
    expect(hook.result.current.collapsed.has(fileKey(files[0]!))).toBe(true);
    act(() => hook.result.current.goFile(1));
    expect(hook.result.current.fileIndex).toBe(1);
    hook.rerender({ target: 'repo:commit-b' });
    expect(hook.result.current.fileIndex).toBe(0);
    expect(hook.result.current.collapsed.size).toBe(0);
    act(() => hook.result.current.goFile(-1));
    expect(hook.result.current.fileIndex).toBe(0);
  });

  it('orders change targets across files and clears their geometry on target changes', () => {
    const hook = renderHook(({ target }) => useMultiDiffNavigation(files, target, false), {
      initialProps: { target: 'repo:changes-a' },
    });
    act(() => {
      hook.result.current.reportOffsets(0, [20, 80]);
      hook.result.current.reportOffsets(1, [30]);
    });
    expect(hook.result.current.changeCount).toBe(3);
    for (const index of [0, 1, 2]) {
      act(() => hook.result.current.goChange(1));
      expect(hook.result.current.changeIndex).toBe(index);
      expect(hook.result.current.fileIndex).toBe(index === 2 ? 1 : 0);
    }
    act(() => hook.result.current.goChange(1));
    expect(hook.result.current.changeIndex).toBe(2);
    act(() => hook.result.current.goChange(-1));
    expect(hook.result.current.fileIndex).toBe(0);
    hook.rerender({ target: 'repo:changes-b' });
    expect(hook.result.current.changeCount).toBe(0);
    expect(hook.result.current.changeIndex).toBe(-1);
  });
});
