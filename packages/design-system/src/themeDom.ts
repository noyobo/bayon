import { ACCENTS, THEME_DEFINITIONS, themeBase, type AccentId, type Theme } from './themeRegistry';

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

export function applyAccent(root: HTMLElement, accent: AccentId): void {
  root.classList.remove(...accentClasses);
  if (accent !== 'gold') root.classList.add(`accent-${accent}`);
}
