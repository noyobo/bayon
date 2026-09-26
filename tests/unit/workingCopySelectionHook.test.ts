import { afterEach, describe, expect, it } from 'bun:test';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  clearWorkingCopySelection,
  landWorkingCopySelection,
  useWorkingCopySelection,
} from '../../apps/desktop/src/features/commit/useWorkingCopySelection';

afterEach(() => {
  cleanup();
});

const a = 'a.ts';
const b = 'b.ts';

function setup(seed: string | null = null) {
  const writes: (string | null)[] = [];
  const hook = renderHook(
    (next: string | null) => useWorkingCopySelection(next, (path) => writes.push(path)),
    { initialProps: seed },
  );
  return { ...hook, writes };
}

describe('Working copy selection', () => {
  it('lands a row and writes the primary once', () => {
    const { result, writes } = setup();
    act(() => result.current.land(a));
    expect(result.current.selected).toEqual([a]);
    expect(result.current.primary).toEqual(a);
    expect(writes).toEqual([a]);
    act(() => result.current.land(a));
    expect(writes).toEqual([a]);
  });

  it('does not write when the range or select-all changes', () => {
    const { result, writes } = setup(a);
    act(() => {
      result.current.shiftStep(1, [a, b]);
      result.current.selectAll([a, b]);
    });
    expect(result.current.selected).toEqual(['a.ts', 'b.ts']);
    expect(writes).toEqual([]);
  });

  it('keeps a path that is still there, and drops a path that left', () => {
    const { result, writes } = setup();
    act(() => result.current.land(a));
    act(() => result.current.click(b, { shift: true, toggle: false }, [a, b]));
    act(() => result.current.prune([b, a]));
    expect(result.current.selected).toEqual([a, b]);
    expect(result.current.primary).toEqual(a);
    act(() => result.current.prune([b]));
    expect(result.current.selected).toEqual([b]);
    expect(result.current.primary).toEqual(b);
    expect(writes.at(-1)).toEqual(b);
  });

  it('takes a late seed once and ignores the dock after that', () => {
    const { result, rerender, writes } = setup(null);
    rerender(a);
    expect(result.current.primary).toEqual(a);
    expect(writes).toEqual([]);
    rerender(b);
    expect(result.current.primary).toEqual(a);
    act(() => result.current.land(b));
    rerender(a);
    expect(result.current.primary).toEqual(b);
  });

  it('clears through the mounted slot and ignores the slot after unmount', () => {
    const { result, unmount, writes } = setup();
    act(() => landWorkingCopySelection(a));
    expect(result.current.primary).toEqual(a);
    act(() => clearWorkingCopySelection());
    expect(result.current.primary).toBeNull();
    expect(writes.at(-1)).toBeNull();
    unmount();
    act(() => landWorkingCopySelection(b));
    expect(writes.at(-1)).toBeNull();
  });
});
