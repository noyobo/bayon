import { afterEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { FileViewModeToggle } from '../../apps/desktop/src/features/file-view/FileViewModeToggle';

afterEach(cleanup);

describe('FileViewModeToggle', () => {
  it('hands the blame mode to the caller with no rev', () => {
    const follow = mock((_kind: string, _rev?: string | null) => {});
    const view = render(
      <FileViewModeToggle path="src/core/ipc.ts" kind="diff" oid="abc1234" onOpenFollow={follow} />,
    );
    fireEvent.click(view.getByRole('button', { name: 'Blame' }));
    expect(follow.mock.calls[0]?.[0]).toBe('blame');
  });

  it('keeps blame on the control but inert when there is nothing to blame', () => {
    const follow = mock((_kind: string, _rev?: string | null) => {});
    const view = render(
      <FileViewModeToggle path="src/new.ts" kind="diff" canBlame={false} onOpenFollow={follow} />,
    );
    const blame = view.getByRole('button', { name: 'Blame' }) as HTMLButtonElement;
    expect(blame.disabled).toBe(true);
    fireEvent.click(blame);
    expect(follow).not.toHaveBeenCalled();
  });
});
