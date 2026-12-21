import { toast } from 'sonner';
import { isTauri } from '@/core/ipc';
import { updateLabel } from './updateLabel';

let releasePrompt: (() => void) | undefined;
let checking = false;
let installing = false;

export async function checkForUpdates(options: { silent: boolean }): Promise<void> {
  if (checking || installing) return;
  if (!isTauri()) {
    if (!options.silent && new URLSearchParams(window.location.search).get('demoUpdate') === '1') {
      toast.info(`Bayon ${updateLabel('27.105.908', '27.0105.0908(1234ddff)')} is available`, {
        description: 'Demo preview only. No files will be installed.',
      });
    }
    return;
  }
  checking = true;
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();

    releasePrompt?.();
    if (!update) {
      toast.dismiss('available-update');
      if (!options.silent) toast.success('Bayon is up to date');
      return;
    }

    const release = () => {
      if (releasePrompt !== release) return;
      releasePrompt = undefined;
      void update.close().catch(() => undefined);
    };
    releasePrompt = release;
    toast.info(`Bayon ${updateLabel(update.version, update.rawJson.displayVersion)} is available`, {
      id: 'available-update',
      description: 'Download and restart to update.',
      duration: 15_000,
      onDismiss: release,
      onAutoClose: release,
      action: {
        label: 'Update now',
        onClick: () => {
          if (installing || releasePrompt !== release) return;
          releasePrompt = undefined;
          installing = true;
          void (async () => {
            try {
              toast.loading('Downloading update…', { id: 'updater' });
              await update.downloadAndInstall();
              toast.success('Update installed — restarting', { id: 'updater' });
              const { relaunch } = await import('@tauri-apps/plugin-process');
              await relaunch();
            } catch (error) {
              toast.error(`Update failed: ${(error as { message?: string }).message ?? error}`, {
                id: 'updater',
              });
            } finally {
              installing = false;
              await update.close().catch(() => undefined);
            }
          })();
        },
      },
    });
  } catch (error) {
    if (!options.silent) {
      toast.error(`Update check failed: ${(error as { message?: string }).message ?? error}`);
    }
  } finally {
    checking = false;
  }
}
