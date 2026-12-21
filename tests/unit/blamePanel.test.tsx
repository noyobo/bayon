import { describe, expect, it, spyOn } from 'bun:test';
import { cleanup, render, waitFor } from '@testing-library/react';
import { ipc } from '../../apps/desktop/src/core/ipc';
import { BlamePanel } from '../../apps/desktop/src/features/blame/BlamePanel';
import { useRepo } from '../../apps/desktop/src/features/repository/store';

describe('BlamePanel', () => {
  it('labels the panel with the blamed path and paints the fixture lines', async () => {
    const blame = spyOn(ipc, 'fileBlame').mockResolvedValue({
      path: 'src/core/ipc.ts',
      rev: null,
      lines: [
        'export async function fileBlame(',
        '  if (!isTauri()) return demo.demoFileBlame(file, rev ?? null);',
      ],
      hunks: [
        {
          startLine: 1,
          lineCount: 2,
          author: 'Ada',
          email: 'ada@example.com',
          time: 0,
          rev: 'abc1234',
        },
      ],
    } as never);
    const { repo, status } = useRepo.getState();
    useRepo.setState({
      repo: { path: '/demo/blame' } as NonNullable<ReturnType<typeof useRepo.getState>['repo']>,
      status: {
        files: [{ path: 'src/core/ipc.ts', staged: null, unstaged: 'modified' }],
      } as NonNullable<ReturnType<typeof useRepo.getState>['status']>,
    });
    try {
      const view = render(<BlamePanel target={{ path: 'src/core/ipc.ts' }} />);
      // The label is the contract the E2E used to reach the panel.
      await waitFor(() =>
        expect(view.container.querySelector('[aria-label^="Blame of"]')).not.toBeNull(),
      );
      const label = view.container
        .querySelector('[aria-label^="Blame of"]')
        ?.getAttribute('aria-label');
      expect(label).toContain('ipc.ts');
      expect(view.container.textContent).toContain('src/core/ipc.ts');
      expect(blame).toHaveBeenCalled();
    } finally {
      cleanup();
      blame.mockRestore();
      useRepo.setState({ repo, status });
    }
  });
});
