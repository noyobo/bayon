import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { demoHistory, demoRangeDiff, demoRepo } from '../../apps/desktop/src/core/demo';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { RangeDiffPanel } from '../../apps/desktop/src/features/diff/RangeDiffPanel';
import { useRepo } from '../../apps/desktop/src/features/repository/store';
import { useUi } from '../../apps/desktop/src/features/ui/store';

const range = { fromOid: 'base', toOid: 'head', fromLabel: 'Base', toLabel: 'Head' };
const reversed = { fromOid: 'head', toOid: 'base', fromLabel: 'Head', toLabel: 'Base' };

afterEach(() => {
  cleanup();
  useUi.setState({
    rangeDiff: null,
    fileView: null,
    selectedFile: null,
    previewSurface: 'changes',
    fullFileDiff: false,
  });
});

describe('comparison direction', () => {
  it('keeps the comparison visible while reviewing and reversing a renamed file', () => {
    useUi.getState().openRangeDiff(range);
    expect(useUi.getState().previewSurface).toBe('history');

    useUi.getState().openCenterDiff({
      path: 'src/new.ts',
      oldPath: 'src/old.ts',
      fromOid: 'base',
      toOid: 'head',
    });
    expect(useUi.getState().rangeDiff).toEqual(range);
    expect(useUi.getState().fileView?.kind).toBe('diff');

    useUi.getState().setFullFileDiff(true);
    useUi.getState().swapRangeDiff();
    expect(useUi.getState()).toMatchObject({
      rangeDiff: reversed,
      selectedFile: { path: 'src/old.ts', staged: false },
      fileView: {
        kind: 'diff',
        target: { path: 'src/old.ts', oldPath: 'src/new.ts', fromOid: 'head', toOid: 'base' },
      },
      fullFileDiff: true,
    });

    useUi.getState().swapRangeDiff();
    expect(useUi.getState().rangeDiff).toEqual(range);
    expect(useUi.getState().fileView?.target).toEqual({
      path: 'src/new.ts',
      oldPath: 'src/old.ts',
      fromOid: 'base',
      toOid: 'head',
    });
  });

  it('swaps the range without retargeting an unrelated file', () => {
    useUi.getState().openCenterDiff({ path: 'src/working.ts' });
    const fileView = useUi.getState().fileView;
    useUi.getState().openRangeDiff(range);
    useUi.getState().swapRangeDiff();
    expect(useUi.getState().rangeDiff).toEqual(reversed);
    expect(useUi.getState().fileView).toBe(fileView);
  });

  it('shows the reversed file list even when the previous direction finishes last', async () => {
    const [head, base] = demoHistory({ limit: 2, skip: 0, refs: [] }).commits;
    const oldRepo = useRepo.getState().repo;
    const fileTree = useUi.getState().fileTree;
    useRepo.setState({ repo: demoRepo });
    useUi.setState({ fileTree: false });
    useUi.getState().openRangeDiff({ fromOid: base.oid, toOid: head.oid });

    const complete = new Map<string, (diffs: FileDiff[]) => void>();
    const read = spyOn(ipc, 'rangeDiff').mockImplementation(
      (_path, from) => new Promise((resolve) => complete.set(from, resolve)),
    );
    function Comparison() {
      const current = useUi((s) => s.rangeDiff);
      return current ? <RangeDiffPanel {...current} /> : null;
    }
    try {
      const view = render(<Comparison />);
      fireEvent.click(view.getByRole('button', { name: 'Swap comparison direction' }));
      await act(async () => complete.get(head.oid)!(demoRangeDiff(head.oid, base.oid)));
      expect(view.getByRole('button', { name: 'src/features/graph/GraphView.tsx' })).toBeDefined();
      await act(async () => complete.get(base.oid)!(demoRangeDiff(base.oid, head.oid)));
      expect(view.queryByRole('button', { name: 'src/features/graph/GraphCanvas.tsx' })).toBeNull();

      act(() => useUi.setState({ fileTree: true }));
      const renamed = { name: 'src/features/graph/GraphView.tsx' };
      expect(view.getByRole('button', renamed)).toBeVisible();
      expect(view.getByRole('button', { name: 'Collapse docs' }).tabIndex).toBe(0);
      fireEvent.click(view.getByRole('button', renamed));
      expect(
        view.container.querySelector('[data-tree-guide="src/features/graph"][data-active]'),
      ).toBeTruthy();
      fireEvent.click(view.getByRole('button', { name: 'Collapse all folders' }));
      expect(view.queryByRole('button', renamed)).toBeNull();
      fireEvent.click(view.getByRole('button', { name: 'Expand all folders' }));
      expect(view.getByRole('button', renamed)).toBeVisible();
    } finally {
      cleanup();
      read.mockRestore();
      useRepo.setState({ repo: oldRepo });
      useUi.setState({ fileTree });
    }
  });

  it('inverts the demo file list and line sides for the two newest Graph commits', () => {
    const [head, base] = demoHistory({ limit: 2, skip: 0, refs: [] }).commits;
    const forward = demoRangeDiff(base.oid, head.oid);
    const backward = demoRangeDiff(head.oid, base.oid);
    expect(forward[0]).toMatchObject({
      path: 'docs/compare-direction.md',
      status: 'new',
      additions: 1,
      deletions: 0,
    });
    expect(backward[0]).toMatchObject({
      path: 'docs/compare-direction.md',
      status: 'deleted',
      additions: 0,
      deletions: 1,
    });
    expect(backward[0].hunks[0].lines).toEqual(
      forward[0].hunks[0].lines.map((line) => ({
        ...line,
        kind: 'deletion',
        oldLineNo: line.newLineNo,
        newLineNo: null,
      })),
    );
    expect(backward[1].path).toBe(forward[1].oldPath!);
    expect(backward[1].oldPath).toBe(forward[1].path);
    expect(demoRangeDiff(head.oid, head.oid)).toEqual([]);
  });
});
