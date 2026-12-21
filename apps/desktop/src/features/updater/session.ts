import type { Update } from '@tauri-apps/plugin-updater';
import type { UpdateState } from './state';
import { updateLabel } from './updateLabel';

type Package = Pick<Update, 'version' | 'rawJson' | 'download' | 'install' | 'close'>;

export function createUpdateSession(publish: (state: UpdateState) => void) {
  let pending: Package | null = null;
  let phase: UpdateState['phase'] = 'idle';
  let version = '';

  function transition(next: UpdateState['phase']) {
    phase = next;
    if (next === 'idle') version = '';
    publish({ phase, version });
  }

  return {
    async prepare(check: () => Promise<Package | null>) {
      if (phase !== 'idle') return;
      transition('checking');
      try {
        pending = await check();
        if (!pending) {
          transition('idle');
          return;
        }
        version = updateLabel(pending.version, pending.rawJson.displayVersion);
        transition('downloading');
        // The plugin retains the verified bytes until install or close.
        await pending.download(undefined, { timeout: 10 * 60_000 });
        transition('ready');
      } catch (error) {
        await pending?.close().catch(() => undefined);
        pending = null;
        transition('idle');
        throw error;
      }
    },

    async restart(relaunch: () => Promise<void>) {
      if (phase !== 'ready' && phase !== 'installed') return;
      transition('installing');
      if (pending) {
        const update = pending;
        pending = null;
        try {
          await update.install();
        } catch (error) {
          transition('idle');
          throw error;
        } finally {
          await update.close().catch(() => undefined);
        }
      }
      try {
        await relaunch();
      } finally {
        // If the process survives, retry only the restart.
        transition('installed');
      }
    },
  };
}
