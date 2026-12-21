import { toast } from 'sonner';
import { isTauri } from '@/core/ipc';
import { createUpdateSession } from './session';
import { useUpdateState } from './state';

const session = createUpdateSession(useUpdateState.setState);
const id = 'updater';

export async function restartToUpdate(): Promise<void> {
  if (!isTauri()) {
    toast.info('Demo preview only. No files will be installed.', { id });
    return;
  }
  try {
    await session.restart(async () => {
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    });
  } catch (error) {
    const installed = useUpdateState.getState().phase === 'installed';
    toast.error(
      installed
        ? 'Update installed. Restart Bayon manually.'
        : 'Update failed. Check for updates to retry.',
      {
        id,
        description: String(error),
      },
    );
  }
}

export async function checkForUpdates({ silent }: { silent: boolean }): Promise<void> {
  if (!isTauri()) {
    if (new URLSearchParams(window.location.search).get('demoUpdate') === '1') {
      useUpdateState.setState({ phase: 'ready', version: '27.0105.0908(1234ddff)' });
    } else {
      if (!silent) toast.info('Updates are available in the desktop app.', { id });
      return;
    }
  }
  if (!silent) toast.loading('Checking for updates…', { id });
  try {
    if (isTauri()) {
      await session.prepare(async () => {
        const { check } = await import('@tauri-apps/plugin-updater');
        const update = await check({ timeout: 30_000 });
        if (update && !silent) toast.loading('Downloading update…', { id });
        return update;
      });
    }
    if (silent) return;
    const { phase, version } = useUpdateState.getState();
    if (phase === 'ready' || phase === 'installed') {
      toast.info(`Bayon ${version} is ready`, {
        id,
        action: { label: 'Restart', onClick: () => void restartToUpdate() },
      });
    } else if (phase === 'idle') {
      toast.success('Bayon is up to date', { id });
    } else {
      toast.info('Update in progress', { id });
    }
  } catch (error) {
    if (!silent) toast.error('Could not prepare update', { id, description: String(error) });
  }
}
