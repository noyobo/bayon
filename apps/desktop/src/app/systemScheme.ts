import { isTauri, systemTheme } from '@/core/ipc';

/**
 * Clear a pinned window theme, then read the OS side.
 *
 * Chromium and Electron follow the system by leaving `NSApp.appearance` unset
 * and reading `effectiveAppearance`. tao's `setTheme('light' | 'dark')` pins
 * that appearance, and `win.theme()` is only a cache of it. `matchMedia`
 * echoes the same pin. Clear the pin, wait a frame for AppKit to apply it,
 * then read `system_theme`. Other desktops have no native read; the media
 * query after the clear is the OS. Returns null when `stillCurrent` flips.
 */
export async function releaseToSystemTheme(stillCurrent: () => boolean): Promise<boolean | null> {
  const media = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (!isTauri()) return stillCurrent() ? media() : null;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    if (!stillCurrent()) return null;
    await getCurrentWindow().setTheme(null);
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
    if (!stillCurrent()) return null;
    const native = await systemTheme();
    if (!stillCurrent()) return null;
    return native ?? media();
  } catch {
    return stillCurrent() ? media() : null;
  }
}
