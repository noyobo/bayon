import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyTheme,
  effectiveThemePalette,
  generateThemesCss,
  oppositeTheme,
  THEME_PAIRS,
  THEMES,
  themeBase,
  themeForSystem,
} from '../../packages/design-system/src';

describe('theme registry', () => {
  it('registers the WebStorm light and dark pair', () => {
    expect(THEMES.find((theme) => theme.id === 'webstorm-dark')).toMatchObject({
      label: 'WebStorm Dark',
      base: 'dark',
    });
    expect(THEMES.find((theme) => theme.id === 'webstorm-light')).toMatchObject({
      label: 'WebStorm Light',
      base: 'light',
    });
    expect(THEME_PAIRS.find((pair) => pair.id === 'webstorm')).toEqual({
      id: 'webstorm',
      label: 'WebStorm',
      light: 'webstorm-light',
      dark: 'webstorm-dark',
    });
    expect(themeBase('webstorm-dark')).toBe('dark');
    expect(themeBase('webstorm-light')).toBe('light');
  });

  it('flips to the other side of a pair and stays put when there is none', () => {
    expect(oppositeTheme('webstorm-dark')).toBe('webstorm-light');
    expect(oppositeTheme('webstorm-light')).toBe('webstorm-dark');
    expect(oppositeTheme('angkor-dusk')).toBe('angkor-dawn');
    expect(oppositeTheme('dracula')).toBeNull();
  });

  it('picks the pair side that matches the OS', () => {
    expect(themeForSystem('angkor-dusk', 'angkor-era', false)).toBe('angkor-dawn');
    expect(themeForSystem('angkor-dawn', 'angkor-era', true)).toBe('angkor-dusk');
    expect(themeForSystem('webstorm-light', 'webstorm', true)).toBe('webstorm-dark');
    expect(themeForSystem('webstorm-dark', 'webstorm', false)).toBe('webstorm-light');
  });

  it('provides complete effective palettes and derived swatches', () => {
    for (const theme of ['webstorm-light', 'webstorm-dark'] as const) {
      const palette = effectiveThemePalette(theme);
      for (const token of [
        'canvas',
        'island',
        'surface',
        'surface-raised',
        'foreground',
        'muted-foreground',
        'syntax-keyword',
        'syntax-string',
        'syntax-function',
        'shadow-island',
      ]) {
        expect(palette[token]).toBeDefined();
      }
    }
    for (const theme of THEMES) {
      expect(
        [theme.swatch.bg, theme.swatch.island, theme.swatch.fg, ...theme.swatch.dots].every(
          (color) => /^#[\da-f]{6}$/.test(color),
        ),
      ).toBe(true);
    }
  });

  it('derives shell roles and keeps only intentional canvas exceptions', () => {
    for (const theme of THEMES) {
      const palette = effectiveThemePalette(theme.id);
      expect(palette.island).toBe(palette.surface);
      expect(palette.glass).toBe(palette.surface);
      expect(palette['island-border']).toBe(palette['border-subtle']);
      if (theme.id !== 'angkor-dusk' && theme.id !== 'angkor-dawn') {
        expect(palette.canvas).toBe(palette.background);
      }
    }
    expect(effectiveThemePalette('angkor-dusk').canvas).not.toBe(
      effectiveThemePalette('angkor-dusk').background,
    );
    expect(effectiveThemePalette('angkor-dawn').canvas).not.toBe(
      effectiveThemePalette('angkor-dawn').background,
    );
  });

  it('keeps generated CSS synchronized with the registry', () => {
    const css = readFileSync(join(import.meta.dir, '../../packages/design-system/src/themes.css'), {
      encoding: 'utf8',
    });
    expect(css).toBe(generateThemesCss());
  });

  it('applies one known theme class without removing unrelated classes', () => {
    const root = document.createElement('html');
    root.className = 'dark theme-github-dark host-class';

    applyTheme(root, 'webstorm-light');

    expect(root.classList.contains('light')).toBe(true);
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.classList.contains('theme-github-dark')).toBe(false);
    expect(root.classList.contains('theme-webstorm-light')).toBe(true);
    expect(root.classList.contains('host-class')).toBe(true);
  });
});
