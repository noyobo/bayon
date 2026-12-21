import { create } from 'zustand';

export type UpdateState = {
  phase: 'idle' | 'checking' | 'downloading' | 'ready' | 'installing' | 'installed';
  version: string;
};

export const useUpdateState = create<UpdateState>(() => ({ phase: 'idle', version: '' }));

export function useUpdateAction() {
  const { phase, version } = useUpdateState();
  const ready = phase === 'ready' || phase === 'installed';
  return {
    ready,
    version,
    busy: phase !== 'idle' && !ready,
    label:
      phase === 'installed'
        ? 'Restart Bayon'
        : phase === 'installing'
          ? 'Updating…'
          : ready
            ? 'Restart to update'
            : null,
    onClick: () => {
      void import('./check').then((updater) =>
        ready ? updater.restartToUpdate() : updater.checkForUpdates({ silent: false }),
      );
    },
  };
}
