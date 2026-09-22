import { type ExternalToast, toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useSettings } from '@/features/settings/store';

/** FreeDesktop-style semantic names (mapped to OS sounds in Rust). */
export type SystemSoundName =
  | 'complete'
  | 'dialog-warning'
  | 'dialog-error'
  | 'edit-copy'
  | 'item-deleted';

export type SoundToastData = ExternalToast & { noSound?: boolean };

export function toastSoundKind(
  kind: 'success' | 'warning' | 'error' | 'info',
): SystemSoundName | null {
  if (kind === 'success') return 'complete';
  if (kind === 'warning') return 'dialog-warning';
  if (kind === 'error') return 'dialog-error';
  return null;
}

export function playSystemSound(name: SystemSoundName): void {
  if (!useSettings.getState().soundFeedback) return;
  void ipc.playSystemSound(name);
}

/** Write clipboard + short copy sound (not the generic success chime). */
export async function copyToClipboard(text: string, successToast?: string): Promise<void> {
  await navigator.clipboard.writeText(text);
  playSystemSound('edit-copy');
  if (successToast) toast.success(successToast, { noSound: true } as SoundToastData);
}

/** Destructive delete/discard success: trash-style sound + optional toast. */
export function notifyDeleted(message: string, data?: SoundToastData): void {
  playSystemSound('item-deleted');
  toast.success(message, { ...data, noSound: true } as SoundToastData);
}
