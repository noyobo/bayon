import {
  type AccentId,
  applyAccent,
  applyTheme,
  THEMES,
  type Theme,
  themeForSystem,
} from '@angkorgit/design-system';
import { isTauri, saveWindowChrome } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';

const SETTINGS_KEY = 'angkorgit-settings';
/** Colors the boot shell in index.html paints with on the next cold start. */
const CHROME_KEY = 'angkorgit-chrome';
const DEFAULT_THEME: Theme = 'angkor-dusk';

type PersistedSettings = {
  theme?: Theme;
  followSystem?: boolean;
  themePairId?: string | null;
  accent?: AccentId;
};

function readPersistedSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { state?: PersistedSettings } & PersistedSettings;
    return parsed.state ?? parsed;
  } catch {
    return {};
  }
}

function resolveTheme(settings: PersistedSettings): Theme {
  const theme = settings.theme ?? DEFAULT_THEME;
  if (!settings.followSystem) return theme;
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return themeForSystem(theme, settings.themePairId ?? null, dark);
}

function canvasHex(theme: Theme): string {
  return THEMES.find((t) => t.id === theme)?.swatch.bg ?? '#1e150d';
}

/** What `window-chrome.json` and `angkorgit-chrome` remember for the next cold start. */
export type BootChrome = {
  background?: string;
  followSystem?: boolean;
  light?: string;
  dark?: string;
};

/**
 * Canvas for the first paint. Follow system uses the pair side that matches the
 * OS right now; a locked theme ignores the OS and keeps `background`.
 */
export function bootCanvas(chrome: BootChrome, prefersDark: boolean): string | null {
  if (chrome.followSystem && chrome.light && chrome.dark) {
    return prefersDark ? chrome.dark : chrome.light;
  }
  return chrome.background ?? null;
}

/**
 * Hand the next cold start the canvas it paints before any JS runs. Follow system
 * stores both pair sides so a later launch can match the OS, not the side at quit.
 */
export function rememberWindowChrome(theme: Theme): void {
  const settings = readPersistedSettings();
  const followSystem = settings.followSystem === true;
  const anchor = settings.theme ?? theme;
  const pairId = settings.themePairId ?? null;
  const light = canvasHex(themeForSystem(anchor, pairId, false));
  const dark = canvasHex(themeForSystem(anchor, pairId, true));
  const locked = canvasHex(theme);
  const background =
    bootCanvas(
      { background: locked, followSystem, light, dark },
      window.matchMedia('(prefers-color-scheme: dark)').matches,
    ) ?? locked;
  try {
    localStorage.setItem(
      CHROME_KEY,
      JSON.stringify({
        background,
        followSystem,
        light: followSystem ? light : undefined,
        dark: followSystem ? dark : undefined,
      }),
    );
  } catch {
    // Private mode / quota — the shell falls back to its built-in colors.
  }
  void saveWindowChrome({
    background,
    followSystem,
    light: followSystem ? light : null,
    dark: followSystem ? dark : null,
  });
}

/**
 * Record the first real paint and drop any leftover boot shell.
 * `frame=tip` means the Graph's first commit came from the host stamp.
 */
let paintLogged = false;

export function logFirstPaint(entry: string): void {
  document.getElementById('boot-shell')?.remove();
  if (paintLogged) return;
  paintLogged = true;
  const mark = (name: string) =>
    Math.round(performance.getEntriesByName?.(name)[0]?.startTime ?? 0);
  void logger.perf('startup.paint', {
    entry,
    frame: useRepo.getState().provisional ? 'tip' : 'empty',
    bundle_ms: mark('bundle-ready'),
    head_ms: mark('repo-head'),
    paint_ms: Math.round(performance.now()),
  });
}

/** @deprecated Use `logFirstPaint`. Kept so older call sites stay valid. */
export function dismissBootShell(entry: string): void {
  logFirstPaint(entry);
}

/** Paint document + native window chrome to match the active theme canvas. */
export async function syncWindowChrome(theme: Theme): Promise<void> {
  const hex = canvasHex(theme);
  document.documentElement.style.setProperty('--boot-canvas', hex);
  document.documentElement.style.background = hex;
  document.documentElement.style.colorScheme = THEMES.find((t) => t.id === theme)?.base ?? 'dark';
  if (document.body) document.body.style.background = hex;
  const root = document.getElementById('root');
  if (root) root.style.background = hex;

  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setBackgroundColor(hex);
  } catch {
    // Capability or older runtime — document paint is enough.
  }
}

/** Apply persisted theme before first React paint (no white/dark flash). */
export function bootTheme(): Theme {
  const settings = readPersistedSettings();
  const theme = resolveTheme(settings);
  applyTheme(document.documentElement, theme);
  if (settings.accent) applyAccent(document.documentElement, settings.accent);
  void syncWindowChrome(theme);
  return theme;
}
