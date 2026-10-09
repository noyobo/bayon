import { afterEach, expect, it, spyOn } from 'bun:test';
import type { CommitInfo } from '@bayon/core';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { CommitDetailsPopover } from '../../apps/desktop/src/features/inspector/CommitDetailsPopover';

afterEach(cleanup);
const commit = (oid: string): CommitInfo => ({
  oid,
  shortOid: oid.slice(0, 7),
  summary: `Summary ${oid}`,
  body: 'Detailed message',
  author: { name: 'Author', email: 'author@example.com', time: 1720000000 },
  committer: { name: 'Author', email: 'author@example.com', time: 1720000000 },
  parents: [],
  refs: [],
  isHead: false,
});

it('loads details only when opened and copies the full hash', async () => {
  const load = spyOn(ipc, 'commitInfo').mockResolvedValue(commit('1234567890'));
  const copy = spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  try {
    const view = render(<CommitDetailsPopover repoPath="/repo" oid="1234567890" />);
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole('button', { name: 'View commit details' }));
    await waitFor(() => expect(view.getByText('Detailed message')).toBeTruthy());
    expect(load).toHaveBeenCalledWith('/repo', '1234567890');
    expect(view.getByText('Author')).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Copy commit hash' }));
    expect(copy).toHaveBeenCalledWith('1234567890');
    fireEvent.keyDown(view.getByRole('dialog', { name: 'Commit details' }), { key: 'Escape' });
    await waitFor(() => expect(view.queryByRole('dialog')).toBeNull());
  } finally {
    load.mockRestore();
    copy.mockRestore();
  }
});

it('drops the old commit popup and ignores its late response after switching commits', async () => {
  let finishOld!: (value: CommitInfo) => void;
  const load = spyOn(ipc, 'commitInfo').mockImplementation((_path, oid) =>
    oid === 'old-oid'
      ? new Promise((resolve) => {
          finishOld = resolve;
        })
      : Promise.resolve(commit(oid)),
  );
  try {
    const view = render(<CommitDetailsPopover repoPath="/repo" oid="old-oid" />);
    fireEvent.click(view.getByRole('button', { name: 'View commit details' }));
    view.rerender(<CommitDetailsPopover repoPath="/repo" oid="new-oid" />);
    expect(view.queryByRole('dialog')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'View commit details' }));
    await waitFor(() => expect(view.getByText('Summary new-oid')).toBeTruthy());
    finishOld(commit('old-oid'));
    await waitFor(() => expect(view.queryByText('Summary old-oid')).toBeNull());
  } finally {
    load.mockRestore();
  }
});
