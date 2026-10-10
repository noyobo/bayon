import {
  ACCENTS,
  accentPrimary,
  customAccentTokens,
  diffSelectionInk,
  effectiveThemePalette,
  normalizeAccent,
  PRIMARY_FOREGROUND_STEPS,
  primaryForegroundScale,
  resolveCustomAccent,
  THEME_DEFINITIONS,
  type Theme,
  themeBase,
} from './themeRegistry';

const themeClasses = THEME_DEFINITIONS.filter(({ id }) => id !== 'dark' && id !== 'light').map(
  ({ id }) => `theme-${id}`,
);
const accentClasses = ACCENTS.filter(({ id }) => id !== 'gold').map(({ id }) => `accent-${id}`);

/** Island is the default. Line adds `chrome-line`, which only overrides geometry. */
export function applyChrome(root: HTMLElement, chrome: string | null | undefined): void {
  root.classList.toggle('chrome-line', chrome === 'line');
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  const base = themeBase(theme);
  root.classList.toggle('dark', base === 'dark');
  root.classList.toggle('light', base === 'light');
  root.classList.remove(...themeClasses);
  if (theme !== 'dark' && theme !== 'light') root.classList.add(`theme-${theme}`);
  paintPrimaryForeground(root);
}

export function applyAccent(
  root: HTMLElement,
  accent: string | null | undefined,
  customHex?: string | null,
): void {
  root.classList.remove(...accentClasses);
  root.style.removeProperty('--primary');
  root.style.removeProperty('--primary-foreground');
  root.style.removeProperty('--accent');
  const id = normalizeAccent(accent);
  if (id === 'custom') {
    const tokens = customAccentTokens(
      resolveCustomAccent(customHex),
      root.classList.contains('light') ? 'light' : 'dark',
    );
    if (tokens) {
      root.style.setProperty('--primary', tokens.primary);
      root.style.setProperty('--primary-foreground', tokens['primary-foreground']);
      root.style.setProperty('--accent', tokens.primary);
    }
    paintPrimaryForeground(root);
    return;
  }
  if (id !== 'gold') root.classList.add(`accent-${id}`);
  paintPrimaryForeground(root);
}

function activeThemeId(root: HTMLElement): Theme {
  const themed = [...root.classList].find((name) => name.startsWith('theme-'));
  if (themed) return themed.slice('theme-'.length) as Theme;
  return root.classList.contains('light') ? 'light' : 'dark';
}

function activePrimary(root: HTMLElement): string | null {
  const inline = root.style.getPropertyValue('--primary').trim();
  if (inline) return inline;
  const base = root.classList.contains('light') ? 'light' : 'dark';
  const accented = [...root.classList].find((name) => name.startsWith('accent-'));
  if (accented) return accentPrimary(accented.slice('accent-'.length), base);
  return effectiveThemePalette(activeThemeId(root)).primary ?? null;
}

function paintPrimaryForeground(root: HTMLElement): void {
  const primary = activePrimary(root);
  const palette = effectiveThemePalette(activeThemeId(root));
  const surface = palette.surface ?? null;
  const scale = primary && surface ? primaryForegroundScale(primary, surface) : null;
  for (const step of PRIMARY_FOREGROUND_STEPS) {
    const name = `--primary-foreground-${step}`;
    if (scale) root.style.setProperty(name, scale[step]);
    else root.style.removeProperty(name);
  }
  const diffInk = primary
    ? diffSelectionInk(primary, palette['surface-raised'], palette.foreground)
    : null;
  for (const name of [
    '--diff-change-bar-check',
    '--diff-change-bar-check-on',
    '--diff-line-check',
  ] as const) {
    if (diffInk) root.style.setProperty(name, diffInk[name]);
    else root.style.removeProperty(name);
  }
}
