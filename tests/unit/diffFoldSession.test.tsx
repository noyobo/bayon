import { afterEach, expect, it } from 'bun:test';
import { act, cleanup, renderHook } from '@testing-library/react';
import {
  demoCommitDiff,
  demoFileText,
  demoSideLaneMultiDiffOid,
} from '../../apps/desktop/src/core/demo';
import { useExpandedDiff } from '../../apps/desktop/src/features/diff/document/useExpandedDiff';

afterEach(cleanup);

it('resets expanded context when hiding is re-enabled and preserves all changes', () => {
  const original = demoCommitDiff(demoSideLaneMultiDiffOid()).find(
    (diff) => diff.path === 'src/shared/reviewRows.ts',
  )!;
  const text = demoFileText(original.path)!;
  const { result, rerender } = renderHook(
    ({ whole }: { whole: boolean }) => useExpandedDiff(original, text, whole),
    { initialProps: { whole: false } },
  );
  expect(result.current.shown!.hunks[0].newStart).toBe(78);
  act(() => result.current.expand(0, 'all-up'));
  expect(result.current.shown!.hunks[0].newStart).toBe(1);
  rerender({ whole: true });
  expect(result.current.shown!.hunks[0].lines).toEqual(original.hunks[0].lines);
  rerender({ whole: false });
  expect(result.current.shown!.hunks[0].newStart).toBe(78);
  expect(result.current.shown!.additions).toBe(original.additions);
  expect(result.current.shown!.deletions).toBe(original.deletions);
});

it('keeps supplied context visible when file text is unavailable', () => {
  const original = demoCommitDiff(demoSideLaneMultiDiffOid()).find(
    (diff) => diff.path === 'src/shared/reviewRows.ts',
  )!;
  const { result } = renderHook(() => useExpandedDiff(original, null, false));
  expect(result.current.shown).toBe(original);
  expect(result.current.expandable).toBe(false);
});
