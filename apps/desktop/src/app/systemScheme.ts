import { isTauri } from '@/core/ipc';

/**
 * The native window theme, once the pin is cleared. `null` means there is no
 * window theme (browser, or Linux), so the media query is the OS.
 */
export function prefersDarkForTheme(
  windowTheme: 'light' | 'dark' | null,
  mediaPrefersDark: boolean,
): boolean {
  if (windowTheme === 'dark') return true;
  if (windowTheme === 'light') return false;
  return mediaPrefersDark;
}

/**
 * Clear a pinned window theme and read the OS side.
 * While follow system is off, `win.setTheme('light' | 'dark')` pins the webview,
 * so `prefers-color-scheme` reports that pin. Clearing it often never emits
 * `change`. Returns null when `stillCurrent` flips during the read.
 */
export async function releaseToSystemTheme(stillCurrent: () => boolean): Promise<boolean | null> {
  const media = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (!isTauri()) return stillCurrent() ? media : null;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    if (!stillCurrent()) return null;
    const win = getCurrentWindow();
    await win.setTheme(null);
    if (!stillCurrent()) return null;
    return prefersDarkForTheme(await win.theme(), media);
  } catch {
    return stillCurrent() ? media : null;
  }
}
