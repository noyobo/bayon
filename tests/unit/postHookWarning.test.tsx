import { describe, expect, it, spyOn } from 'bun:test';
import type { PostHookWarning } from '@bayon/core';
import { toast } from 'sonner';
import * as confirmModule from '@/components/confirm';
import { ConfirmHost } from '../../apps/desktop/src/components/confirm';
import { DEMO_POST_HOOK_PATH, demoCheckout, demoRepoAt } from '../../apps/desktop/src/core/demo';
import { ipc, listenPostHookWarnings } from '../../apps/desktop/src/core/ipc';
import { showPostHookWarning } from '../../apps/desktop/src/shared/postHookWarning';

describe('post-operation hook warnings', () => {
  it('publishes a demo checkout warning after switching branches', async () => {
    const originalBranch = demoRepoAt(DEMO_POST_HOOK_PATH).headBranch!;
    const next = originalBranch === 'develop' ? 'main' : 'develop';
    const warnings: PostHookWarning[] = [];
    const unlisten = await listenPostHookWarnings((warning) => {
      expect(demoRepoAt(warning.repoPath).headBranch).toBe(next);
      warnings.push(warning);
    });
    try {
      await ipc.checkout(DEMO_POST_HOOK_PATH, next);
      await ipc.checkout(DEMO_POST_HOOK_PATH, next);
      expect(warnings).toEqual([
        expect.objectContaining({
          hook: 'post-checkout',
          repoPath: DEMO_POST_HOOK_PATH,
          message: expect.stringContaining('status 2'),
          output: expect.stringContaining('could not find its template'),
        }),
      ]);
    } finally {
      unlisten();
      demoCheckout(DEMO_POST_HOOK_PATH, originalBranch);
    }
  });

  it('offers a warning with an action to read the captured output', async () => {
    const warning = spyOn(toast, 'warning').mockReturnValue('post-hook');
    try {
      showPostHookWarning({
        repoPath: '/Users/demo/projects/post-hook/',
        hook: 'post-merge',
        message: 'The hook exited with status 2.',
        output: 'Workspace generation failed.',
      });
      expect(warning).toHaveBeenCalledWith(
        'post-merge warning',
        expect.objectContaining({
          description: 'Git applied the change in post-hook. The hook exited with status 2.',
        }),
      );
      const action = warning.mock.calls[0][1]?.action;
      if (
        !action ||
        typeof action !== 'object' ||
        !('onClick' in action) ||
        typeof action.onClick !== 'function'
      ) {
        throw new Error('Warning has no output action');
      }
      // Radix portals do not settle under happy-dom, so assert the wiring: the
      // action hands the hook's output to the confirm dialog.
      const dialog = spyOn(confirmModule, 'confirmDialog').mockResolvedValue(false);
      action.onClick();
      expect(dialog).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'post-merge warning',
          details: 'Workspace generation failed.',
          hideCancel: true,
        }),
      );
      dialog.mockRestore();
    } finally {
      warning.mockRestore();
    }
  });
});
