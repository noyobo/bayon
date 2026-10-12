import { expect, it, spyOn } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { useDiffDocument } from '../../apps/desktop/src/features/diff/document/diffDocument';

it('publishes commit Diff and matching text together while retaining the previous identity', async () => {
  let nextDiff: Promise<FileDiff> = Promise.resolve(sample('old'));
  let nextText: Promise<string | null> = Promise.resolve('old');
  const diffSpy = spyOn(ipc, 'commitFileDiff').mockImplementation(() => nextDiff);
  const textSpy = spyOn(ipc, 'diffFileText').mockImplementation(() => nextText);
  try {
    const { result, rerender } = renderHook(
      (props: { oid: string }) =>
        useDiffDocument({
          repoPath: '/repo',
          target: { path: 'a.ts', oid: props.oid },
          wholeFile: false,
        }),
      { initialProps: { oid: 'old' } },
    );
    await act(async () => {});
    const oldPaint = result.current.shown;
    const oldLines = result.current.lines;
    let releaseDiff!: (value: FileDiff) => void;
    let releaseText!: (value: string) => void;
    nextDiff = new Promise((resolve) => {
      releaseDiff = resolve;
    });
    nextText = new Promise((resolve) => {
      releaseText = resolve;
    });
    rerender({ oid: 'new' });
    await act(async () => {
      releaseDiff(sample('new'));
    });
    expect(result.current.shown).toBe(oldPaint);
    expect(result.current.lines).toBe(oldLines);
    expect(result.current.paintTarget?.oid).toBe('old');
    expect(result.current.actionsReady).toBe(false);
    await act(async () => {
      releaseText('new');
    });
    expect(result.current.original?.hunks[0]?.lines[0]?.content).toBe('new');
    expect(result.current.lines).toEqual(['new']);
    expect(result.current.paintTarget?.oid).toBe('new');
    expect(result.current.actionsReady).toBe(true);
  } finally {
    cleanup();
    diffSpy.mockRestore();
    textSpy.mockRestore();
  }
});

it('loads the HEAD-to-worktree document and keeps its old coordinates disabled during a toggle', async () => {
  let next: Promise<FileDiff | null> = Promise.resolve(sample('complete worktree'));
  const selectionSpy = spyOn(ipc, 'commitSelectionDiff').mockImplementation(
    () => next as Promise<FileDiff>,
  );
  const textSpy = spyOn(ipc, 'commitSelectionText').mockResolvedValue('complete worktree');
  const legacySpy = spyOn(ipc, 'diffFile').mockImplementation(() => {
    throw new Error('Selection must not fetch index-side diffs');
  });
  try {
    const { result, rerender } = renderHook(
      (props: { ignoreWhitespace: boolean }) =>
        useDiffDocument({
          repoPath: '/repo',
          target: { path: 'a.ts', staged: true },
          wholeFile: false,
          workingSelection: true,
          ...props,
        }),
      { initialProps: { ignoreWhitespace: false } },
    );
    await act(async () => {});
    expect(result.current.original?.hunks[0]?.lines[0]?.content).toBe('complete worktree');
    expect(result.current.actionsReady).toBe(true);
    expect(result.current.sides).toBeNull();
    expect(result.current.lines).toEqual(['complete worktree']);
    expect(legacySpy).not.toHaveBeenCalled();
    let release!: (value: FileDiff) => void;
    next = new Promise((resolve) => {
      release = resolve;
    });
    rerender({ ignoreWhitespace: true });
    expect(result.current.actionsReady).toBe(false);
    await act(async () => {
      release(sample('filtered'));
    });
    expect(result.current.original?.hunks[0]?.lines[0]?.content).toBe('filtered');
    expect(result.current.actionsReady).toBe(true);
  } finally {
    cleanup();
    selectionSpy.mockRestore();
    textSpy.mockRestore();
    legacySpy.mockRestore();
  }
});

function sample(content: string): FileDiff {
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    additions: 1,
    deletions: 0,
    isBinary: false,
    isImage: false,
    oldBytes: null,
    newBytes: null,
    hunks: [
      {
        header: '@@ -1,0 +1,1 @@',
        oldStart: 1,
        oldLines: 0,
        newStart: 1,
        newLines: 1,
        lines: [{ kind: 'addition', oldLineNo: null, newLineNo: 1, content }],
      },
    ],
  };
}

it('keeps retained paint read-only across whitespace toggles and status refreshes', async () => {
  let next: Promise<FileDiff | null> = Promise.resolve(sample('original'));
  const diffSpy = spyOn(ipc, 'diffFile').mockImplementation(() => next);
  const textSpy = spyOn(ipc, 'diffFileText').mockResolvedValue(null);
  try {
    const { result, rerender } = renderHook(
      (props: { ignoreWhitespace: boolean; refreshKey: string }) =>
        useDiffDocument({
          repoPath: '/repo',
          target: { path: 'a.ts' },
          wholeFile: false,
          ...props,
        }),
      { initialProps: { ignoreWhitespace: false, refreshKey: 'partial' } },
    );
    await act(async () => {});
    expect(result.current.actionsReady).toBe(true);

    for (const props of [
      { ignoreWhitespace: true, refreshKey: 'partial' },
      { ignoreWhitespace: false, refreshKey: 'partial' },
      { ignoreWhitespace: false, refreshKey: 'updated-index' },
    ]) {
      const previousPaint = result.current.shown;
      let release!: (diff: FileDiff | null) => void;
      next = new Promise((resolve) => {
        release = resolve;
      });
      rerender(props);
      expect(result.current.shown).toBe(previousPaint);
      expect(result.current.actionsReady).toBe(false);
      await act(async () => {
        release(sample(`${props.ignoreWhitespace}|${props.refreshKey}`));
      });
      expect(result.current.actionsReady).toBe(true);
      expect(result.current.shown?.hunks[0]?.lines[0]?.content).toBe(
        `${props.ignoreWhitespace}|${props.refreshKey}`,
      );
    }
  } finally {
    cleanup();
    diffSpy.mockRestore();
    textSpy.mockRestore();
  }
});
