import { afterEach, describe, expect, it } from 'bun:test';
import { DropdownMenu, DropdownMenuContent } from '@bayon/design-system';
import { cleanup, render } from '@testing-library/react';
import { FileActionsMenu } from '../../apps/desktop/src/features/file-actions/FileActionsMenu';

afterEach(cleanup);

const menu = (props: Record<string, unknown>) =>
  render(
    <DropdownMenu open>
      <DropdownMenuContent>
        <FileActionsMenu
          repoPath="/demo/repo"
          filePath="src/core/ipc.ts"
          source="working-copy"
          externalEditor={null as never}
          remotes={[] as never}
          headBranch="main"
          {...props}
        />
      </DropdownMenuContent>
    </DropdownMenu>,
  );

describe('FileActionsMenu', () => {
  it('offers blame at the selected commit', () => {
    const view = menu({ blameAtOid: 'abc1234' });
    expect(view.getAllByRole('menuitem').map((item) => (item.textContent ?? '').trim())).toContain(
      'Blame at this commit',
    );
  });

  it('drops that item when no commit is selected', () => {
    const view = menu({});
    expect(
      view.getAllByRole('menuitem').map((item) => (item.textContent ?? '').trim()),
    ).not.toContain('Blame at this commit');
  });
});
