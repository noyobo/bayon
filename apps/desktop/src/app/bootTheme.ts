import {
  type AccentId,
  applyAccent,
  applyTheme,
  THEMES,
  type Theme,
  themeForSystem,
} from '@angkorgit/design-system';
import { isTauri, saveWindowChrome } from '@/core/ipc';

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

/** Live token value, or null while it is still an unsubstituted `var()` reference. */
function token(name: string): string | null {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return !raw || raw.includes('var(') ? null : `hsl(${raw})`;
}

/**
 * Hand the next cold start the colors it needs before any JS runs: Rust paints the
 * window and webview with the canvas, the inline boot shell paints the panes.
 */
export function rememberWindowChrome(theme: Theme): void {
  const background = canvasHex(theme);
  const island = token('--island') ?? token('--surface');
  try {
    localStorage.setItem(CHROME_KEY, JSON.stringify({ background, island }));
  } catch {
    // Private mode / quota — the shell falls back to its built-in colors.
  }
  void saveWindowChrome(background);
}

/** Drop the boot shell once the real panes have committed. */
export function dismissBootShell(): void {
  document.getElementById('boot-shell')?.remove();
}

/** Paint document + native window chrome to match the active theme canvas. */
export async function syncWindowChrome(theme: Theme): Promise<void> {
  const hex = canvasHex(theme);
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
