import { expect, it } from 'bun:test';
import { act, cleanup, render } from '@testing-library/react';
import {
  DEMO_DIFF_SWITCH_PATHS,
  demoCommitSelectionDiff,
  demoRepo,
} from '../../apps/desktop/src/core/demo';
import {
  VirtualInlineDiff,
  VirtualSplitDiff,
} from '../../apps/desktop/src/features/diff/render/VirtualDiff';

it('seeds long and short working diffs with different hunk shapes and wrapping text', () => {
  const [long, short] = DEMO_DIFF_SWITCH_PATHS.map((path) =>
    demoCommitSelectionDiff(demoRepo.path, path),
  );
  expect(long!.hunks[0]!.lines).toHaveLength(361);
  expect(short!.hunks[0]!.lines).toHaveLength(7);
  expect(long!.hunks[0]!.header).not.toBe(short!.hunks[0]!.header);
  expect(long!.hunks[0]!.lines[1]!.content.length).toBeGreaterThan(200);
});

for (const mode of ['inline', 'split'] as const) {
  for (const wrap of [false, true]) {
    it(`reuses ${mode} panes and matching rows across long/short file switches (wrap: ${wrap})`, async () => {
      const root = document.createElement('div');
      Object.defineProperties(root, {
        clientWidth: { value: 800 },
        clientHeight: { value: 100 },
      });
      root.scrollTo = ((options: ScrollToOptions) => {
        root.scrollTop = options.top ?? root.scrollTop;
      }) as typeof root.scrollTo;
      document.body.append(root);
      const View = mode === 'inline' ? VirtualInlineDiff : VirtualSplitDiff;
      const [long, short] = DEMO_DIFF_SWITCH_PATHS.map((path) =>
        demoCommitSelectionDiff(demoRepo.path, path),
      );
      const props = {
        scrollRef: { current: root },
        language: 'typescript',
        useWordDiff: false,
        wrap,
      };
      try {
        const view = render(<View {...props} diff={long!} />, { container: root });
        await act(async () => {});
        const panes = [...root.querySelectorAll('[data-diff-pane]')];
        expect(panes).toHaveLength(mode === 'inline' ? 1 : 2);
        const row = root.querySelector('[data-diff-layer] [data-diff-row]');
        expect(row).not.toBeNull();
        const frame = root.querySelector<HTMLElement>('[data-diff-content-h]')!;
        const longHeight = Number(frame.dataset.diffContentH);
        const selection = window.getSelection()!;
        const range = document.createRange();
        range.selectNodeContents(row!);
        selection.addRange(range);

        view.rerender(<View {...props} diff={short!} />);
        await act(async () => {});
        const nextPanes = [...root.querySelectorAll('[data-diff-pane]')];
        expect(nextPanes).toHaveLength(panes.length);
        nextPanes.forEach((pane, index) => expect(pane).toBe(panes[index]));
        expect(root.querySelector('[data-diff-content-h]')).toBe(frame);
        expect(root.querySelector('[data-diff-layer] [data-diff-row]')).toBe(row);
        expect(selection.rangeCount).toBe(0);
        expect(Number(frame.dataset.diffContentH)).toBeLessThan(longHeight);
        expect(root.textContent).toContain(DEMO_DIFF_SWITCH_PATHS[1]);
        expect(root.textContent).not.toContain(DEMO_DIFF_SWITCH_PATHS[0]);

        view.rerender(<View {...props} diff={long!} />);
        await act(async () => {});
        expect(root.querySelector('[data-diff-layer] [data-diff-row]')).toBe(row);
        expect(Number(frame.dataset.diffContentH)).toBe(longHeight);
        expect(root.textContent).toContain(DEMO_DIFF_SWITCH_PATHS[0]);
      } finally {
        window.getSelection()?.removeAllRanges();
        cleanup();
        root.remove();
      }
    });
  }
}
