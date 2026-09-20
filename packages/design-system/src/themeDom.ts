import {
  ACCENTS,
  customAccentTokens,
  normalizeAccent,
  resolveCustomAccent,
  THEME_DEFINITIONS,
  type Theme,
  themeBase,
} from './themeRegistry';

const themeClasses = THEME_DEFINITIONS.filter(({ id }) => id !== 'dark' && id !== 'light').map(
  ({ id }) => `theme-${id}`,
);
const accentClasses = ACCENTS.filter(({ id }) => id !== 'gold').map(({ id }) => `accent-${id}`);

export function applyTheme(root: HTMLElement, theme: Theme): void {
  const base = themeBase(theme);
  root.classList.toggle('dark', base === 'dark');
  root.classList.toggle('light', base === 'light');
  root.classList.remove(...themeClasses);
  if (theme !== 'dark' && theme !== 'light') root.classList.add(`theme-${theme}`);
}

export function applyAccent(
  root: HTMLElement,
  accent: string | null | undefined,
  customHex?: string | null,
): void {
  root.classList.remove(...accentClasses);
  root.style.removeProperty('--primary');
  root.style.removeProperty('--primary-foreground');
  const id = normalizeAccent(accent);
  if (id === 'custom') {
    const tokens = customAccentTokens(
      resolveCustomAccent(customHex),
      root.classList.contains('light') ? 'light' : 'dark',
    );
    if (!tokens) return;
    root.style.setProperty('--primary', tokens.primary);
    root.style.setProperty('--primary-foreground', tokens['primary-foreground']);
    return;
  }
  if (id !== 'gold') root.classList.add(`accent-${id}`);
}
