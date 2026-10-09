import { afterEach, expect, it } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  fileKey,
  useMultiDiffNavigation,
} from '../../apps/desktop/src/features/diff/useMultiDiffNavigation';

afterEach(cleanup);
it('restores a folded card without expanding it; explicit file navigation still expands', () => {
  const diff = { path: 'main.ts', oldPath: null } as FileDiff;
  const target = 'folded-card-follow-roundtrip';
  const first = renderHook(() => useMultiDiffNavigation([diff], target, true));
  act(() => first.result.current.toggleFile(fileKey(diff), 0));
  expect(first.result.current.collapsed.has(fileKey(diff))).toBe(true);
  first.unmount();
  const returned = renderHook(() => useMultiDiffNavigation([diff], target, true));
  act(() => returned.result.current.locateFile(0));
  expect(returned.result.current.collapsed.has(fileKey(diff))).toBe(true);
  act(() => returned.result.current.jumpTo(0));
  expect(returned.result.current.collapsed.has(fileKey(diff))).toBe(false);
});
