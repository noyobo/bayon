import type { PostHookWarning } from '@bayon/core';
import { toast } from 'sonner';
import { basename } from './utils';

export function showPostHookWarning(warning: PostHookWarning): void {
  const title = `${warning.hook} warning`;
  const repoName = basename(warning.repoPath.replace(/\\/g, '/').replace(/\/+$/, ''));
  const description = `Git applied the change in ${repoName}. ${warning.message}`;
  toast.warning(title, {
    description,
    duration: 12000,
    action: {
      label: 'View output',
      onClick: () => {
        void import('@/components/confirm').then(({ confirmDialog }) =>
          confirmDialog({
            title,
            description,
            path: warning.repoPath,
            details: warning.output || 'The hook produced no output.',
            confirmLabel: 'Close',
            hideCancel: true,
          }),
        );
      },
    },
  });
}
