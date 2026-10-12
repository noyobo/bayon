import { type PushFailure, pushFailure } from '@bayon/core';
import { toast } from 'sonner';

export function notifyPushFailure(error: unknown, remote: string, branch?: string): PushFailure {
  const failure = pushFailure(error, remote, branch);
  toast.error(failure.title, {
    description: failure.description,
    duration: 10000,
    action: {
      label: 'View details',
      onClick: () => {
        void import('@/components/confirm').then(({ confirmDialog }) =>
          confirmDialog({
            title: failure.title,
            description: failure.description,
            details: failure.details,
            confirmLabel: 'Close',
            hideCancel: true,
          }),
        );
      },
    },
  });
  return failure;
}
