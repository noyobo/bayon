import { afterEach, expect, it, spyOn } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, render } from '@testing-library/react';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { DiffPanel } from '../../apps/desktop/src/features/diff/DiffPanel';
import { useRepo } from '../../apps/desktop/src/features/repository/store';

const diff: FileDiff = {
  path: 'refresh.ts',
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
      header: '@@ -1,1 +1,2 @@',
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 2,
      lines: [
        { kind: 'context', oldLineNo: 1, newLineNo: 1, content: 'keep' },
        { kind: 'addition', oldLineNo: null, newLineNo: 2, content: 'added' },
      ],
    },
  ],
};

afterEach(cleanup);

it('keeps the diff overview and scrollbar ownership throughout a working-copy refresh', async () => {
  const previous = useRepo.getState();
  let pending = false;
  let finish!: (diff: FileDiff | null) => void;
  // Working copy reads through the selection pair, not `diffFile`.
  const load = spyOn(ipc, 'commitSelectionDiff').mockImplementation(() =>
    pending
      ? new Promise((resolve) => {
          finish = resolve;
        })
      : Promise.resolve(diff),
  );
  const text = spyOn(ipc, 'commitSelectionText').mockResolvedValue('keep\nadded\n');
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
  const viewport = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get: () => 2000,
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 600,
  });
  try {
    useRepo.setState({
      repo: { ...previous.repo, path: '/refresh-repo' } as NonNullable<typeof previous.repo>,
      status: { files: [{ path: diff.path, staged: null, unstaged: 'modified' }] } as NonNullable<
        typeof previous.status
      >,
    });
    const view = render(<DiffPanel target={{ path: diff.path }} />);
    await act(async () => {});
    const overview = view.getByRole('scrollbar');
    const scroll = view.container.querySelector('.scrollbar-none')!;
    expect(scroll).toBeTruthy();

    pending = true;
    act(() => useRepo.setState({ statusVersion: previous.statusVersion + 1 }));
    expect(view.getByRole('scrollbar')).toBe(overview);
    expect(scroll.classList.contains('scrollbar-none')).toBe(true);

    await act(async () => {
      finish(diff);
    });
    expect(view.getByRole('scrollbar')).toBe(overview);
    expect(scroll.classList.contains('scrollbar-none')).toBe(true);
  } finally {
    cleanup();
    load.mockRestore();
    text.mockRestore();
    if (height) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', height);
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollHeight');
    if (viewport) Object.defineProperty(HTMLElement.prototype, 'clientHeight', viewport);
    else Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
    useRepo.setState(previous);
  }
});
