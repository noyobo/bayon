import {
  applyAccent,
  applyChrome,
  applyTheme,
  normalizeTheme,
  THEMES,
  type Theme,
  themeForSystem,
} from '@bayon/design-system';
import { BOOT_CANVAS_DARK, BOOT_ISLAND_DARK } from '@/app/bootChromeDefaults';
import { isTauri, saveWindowChrome } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';

const SETTINGS_KEY = 'bayon-settings';
const LEGACY_SETTINGS_KEY = 'angkorgit-settings';
/** Colors the boot shell in index.html paints with on the next cold start. */
const CHROME_KEY = 'bayon-chrome';
const FALLBACK_CANVAS = BOOT_CANVAS_DARK;
const FALLBACK_ISLAND = BOOT_ISLAND_DARK;

type PersistedSettings = {
  theme?: Theme;
  followSystem?: boolean;
  themePairId?: string | null;
  accent?: string;
  customAccent?: string;
  chrome?: string;
};

function readLocal(key: string, legacy: string): string | null {
  const current = localStorage.getItem(key);
  if (current != null) return current;
  const old = localStorage.getItem(legacy);
  if (old == null) return null;
  try {
    localStorage.setItem(key, old);
  } catch {
    /* ignore quota */
  }
  return old;
}

function readPersistedSettings(): PersistedSettings {
  try {
    const raw = readLocal(SETTINGS_KEY, LEGACY_SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { state?: PersistedSettings } & PersistedSettings;
    return parsed.state ?? parsed;
  } catch {
    return {};
  }
}

/** Scheme Rust injected from `NSApp.effectiveAppearance`. Absent in the browser. */
function hostScheme(): 'dark' | 'light' | null {
  const scheme = (window as Window & { __BAYON_SCHEME__?: unknown }).__BAYON_SCHEME__;
  return scheme === 'dark' || scheme === 'light' ? scheme : null;
}

function resolveTheme(settings: PersistedSettings): Theme {
  const theme = normalizeTheme(settings.theme);
  const followSystem = settings.followSystem ?? true;
  const pairId = settings.themePairId ?? 'angkor-era';
  if (!followSystem) return theme;
  const host = hostScheme();
  const dark =
    host != null ? host === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  return themeForSystem(theme, pairId, dark);
}

function canvasHex(theme: Theme): string {
  return THEMES.find((t) => t.id === theme)?.swatch.bg ?? FALLBACK_CANVAS;
}

function islandHex(theme: Theme): string {
  return THEMES.find((t) => t.id === theme)?.swatch.island ?? FALLBACK_ISLAND;
}

function schemeOf(theme: Theme): 'dark' | 'light' {
  return THEMES.find((t) => t.id === theme)?.base ?? 'dark';
}

/** What `window-chrome.json` and `bayon-chrome` remember for the next cold start. */
export type BootChrome = {
  background?: string;
  island?: string;
  followSystem?: boolean;
  light?: string;
  dark?: string;
  islandLight?: string;
  islandDark?: string;
  scheme?: 'dark' | 'light';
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

/** Island plate color — same follow-system rules as `bootCanvas`. */
export function bootIsland(chrome: BootChrome, prefersDark: boolean): string | null {
  if (chrome.followSystem && chrome.islandLight && chrome.islandDark) {
    return prefersDark ? chrome.islandDark : chrome.islandLight;
  }
  if (chrome.followSystem && chrome.light && chrome.dark && !chrome.island) {
    // Legacy chrome without island fields — fall back to canvas (still not white).
    return prefersDark ? chrome.dark : chrome.light;
  }
  return chrome.island ?? chrome.background ?? null;
}

/** `color-scheme` for the first paint. Follow system tracks the OS. */
export function bootScheme(chrome: BootChrome, prefersDark: boolean): 'dark' | 'light' {
  if (chrome.followSystem) return prefersDark ? 'dark' : 'light';
  return chrome.scheme ?? 'dark';
}

/**
 * Hand the next cold start the canvas it paints before any JS runs. Follow system
 * stores both pair sides so a later launch can match the OS, not the side at quit.
 */
export function rememberWindowChrome(theme: Theme, prefersDark?: boolean): void {
  const settings = readPersistedSettings();
  const followSystem = settings.followSystem ?? true;
  const anchor = settings.theme ?? theme;
  const pairId = settings.themePairId ?? 'angkor-era';
  const lightTheme = themeForSystem(anchor, pairId, false);
  const darkTheme = themeForSystem(anchor, pairId, true);
  const light = canvasHex(lightTheme);
  const dark = canvasHex(darkTheme);
  const islandLight = islandHex(lightTheme);
  const islandDark = islandHex(darkTheme);
  const locked = canvasHex(theme);
  const lockedIsland = islandHex(theme);
  const scheme = schemeOf(theme);
  const liveDark = prefersDark ?? window.matchMedia('(prefers-color-scheme: dark)').matches;
  const background =
    bootCanvas({ background: locked, followSystem, light, dark }, liveDark) ?? locked;
  const island =
    bootIsland(
      {
        island: lockedIsland,
        followSystem,
        islandLight,
        islandDark,
        background: locked,
        light,
        dark,
      },
      liveDark,
    ) ?? lockedIsland;
  const liveScheme = bootScheme({ followSystem, scheme }, liveDark);
  try {
    localStorage.setItem(
      CHROME_KEY,
      JSON.stringify({
        background,
        island,
        scheme: liveScheme,
        followSystem,
        light: followSystem ? light : undefined,
        dark: followSystem ? dark : undefined,
        islandLight: followSystem ? islandLight : undefined,
        islandDark: followSystem ? islandDark : undefined,
      }),
    );
  } catch {
    // Private mode / quota — the shell falls back to its built-in colors.
  }
  void saveWindowChrome({
    background,
    island,
    scheme: liveScheme,
    followSystem,
    light: followSystem ? light : null,
    dark: followSystem ? dark : null,
    islandLight: followSystem ? islandLight : null,
    islandDark: followSystem ? islandDark : null,
  });
}

/**
 * Record the first real paint and drop any leftover boot shell.
 * `frame=tip` means the Graph's first commit came from the host stamp.
 * `?holdBootShell=1` keeps the shell for preview (demo / cold-start tuning).
 */
let paintLogged = false;

/** Test seam: the latch is module state, shared by every test file in the run. */
export function resetFirstPaint(): void {
  paintLogged = false;
}

export function holdBootShell(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('holdBootShell') === '1';
  } catch {
    return false;
  }
}

export function logFirstPaint(entry: string): void {
  if (!holdBootShell()) {
    document.getElementById('boot-shell')?.remove();
  }
  if (paintLogged) return;
  paintLogged = true;
  const mark = (name: string) =>
    Math.round(performance.getEntriesByName?.(name)[0]?.startTime ?? 0);
  void logger.perf('startup.paint', {
    entry,
    frame: useRepo.getState().provisional ? 'tip' : 'empty',
    hold_shell: holdBootShell(),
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
  const island = islandHex(theme);
  const scheme = schemeOf(theme);
  document.documentElement.style.setProperty('--boot-canvas', hex);
  document.documentElement.style.setProperty('--boot-island', island);
  document.documentElement.style.background = hex;
  document.documentElement.style.colorScheme = scheme;
  if (document.body) document.body.style.background = hex;
  // #root stays transparent. The colonnade is a body sibling; an opaque root hides it.

  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const win = getCurrentWindow();
    await win.setBackgroundColor(hex);
    // Follow system stays unpinned. Clearing the window theme on every paint
    // fires onThemeChanged and the page samples the old pin again.
    if (!useSettings.getState().followSystem) await win.setTheme(scheme);
  } catch {
    // Capability or older runtime — document paint is enough.
  }
}

/** Apply persisted theme before first React paint (no white/dark flash). */
export function bootTheme(): Theme {
  const settings = readPersistedSettings();
  const theme = resolveTheme(settings);
  applyTheme(document.documentElement, theme);
  applyChrome(document.documentElement, settings.chrome);
  if (settings.accent) {
    applyAccent(document.documentElement, settings.accent, settings.customAccent);
  }
  void syncWindowChrome(theme);
  return theme;
}
