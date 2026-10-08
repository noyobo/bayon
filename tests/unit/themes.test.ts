import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ACCENTS,
  applyAccent,
  applyChrome,
  applyTheme,
  customAccentTokens,
  DEFAULT_CUSTOM_ACCENT,
  effectiveThemePalette,
  generateThemesCss,
  normalizeAccent,
  normalizeCustomAccent,
  normalizeTheme,
  oppositeTheme,
  primaryForegroundScale,
  resolveCustomAccent,
  THEME_DEFINITIONS,
  THEME_PAIRS,
  THEMES,
  themeBase,
  themeForSystem,
} from '../../packages/design-system/src';

describe('theme registry', () => {
  it('exposes five complete pairs and keeps structural bases out of THEMES', () => {
    expect(THEME_PAIRS).toHaveLength(5);
    expect(THEME_PAIRS.map((p) => p.id)).toEqual([
      'angkor-era',
      'github',
      'vscode',
      'webstorm',
      'xcode',
    ]);
    for (const pair of THEME_PAIRS) {
      expect(THEMES.find((t) => t.id === pair.light)?.base).toBe('light');
      expect(THEMES.find((t) => t.id === pair.dark)?.base).toBe('dark');
    }
    expect(THEMES.some((t) => t.id === 'dark' || t.id === 'light')).toBe(false);
    expect(THEME_DEFINITIONS.some((t) => t.id === 'dark')).toBe(true);
    expect(THEME_DEFINITIONS.some((t) => t.id === 'light')).toBe(true);
    expect(effectiveThemePalette('dark').foreground).toBeDefined();
    expect(effectiveThemePalette('light').foreground).toBeDefined();
  });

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

  it('locks Xcode Default syntax colors from the cross-checked ports', () => {
    const dark = effectiveThemePalette('xcode-dark');
    const light = effectiveThemePalette('xcode-light');
    expect(dark['syntax-keyword']).toBe('335 100% 74%');
    expect(dark['syntax-string']).toBe('5 96% 68%');
    expect(dark['syntax-number']).toBe('50 52% 61%');
    expect(dark['syntax-function']).toBe('168 38% 62%');
    expect(dark['syntax-variable']).toBe('193 55% 55%');
    expect(dark['syntax-type']).toBe('168 73% 81%');
    expect(dark['muted-foreground']).toBe('209 11% 55%');
    expect(light['syntax-keyword']).toBe('305 48% 46%');
    expect(light['syntax-string']).toBe('7 77% 46%');
    expect(light['syntax-number']).toBe('239 69% 50%');
    expect(light['syntax-function']).toBe('186 37% 39%');
    expect(light['syntax-variable']).toBe('198 94% 35%');
    expect(light['syntax-type']).toBe('185 45% 25%');
  });

  it('normalizes removed and structural theme ids to the default', () => {
    expect(normalizeTheme('dracula')).toBe('angkor-dusk');
    expect(normalizeTheme('dark')).toBe('angkor-dusk');
    expect(normalizeTheme('light')).toBe('angkor-dusk');
    expect(normalizeTheme(undefined)).toBe('angkor-dusk');
    expect(normalizeTheme(null)).toBe('angkor-dusk');
    expect(normalizeTheme('github-light')).toBe('github-light');
    expect(normalizeTheme('xcode-dark')).toBe('xcode-dark');
  });

  it('flips to the other side of a pair and stays put when there is none', () => {
    expect(oppositeTheme('webstorm-dark')).toBe('webstorm-light');
    expect(oppositeTheme('webstorm-light')).toBe('webstorm-dark');
    expect(oppositeTheme('angkor-dusk')).toBe('angkor-dawn');
    expect(oppositeTheme('dark')).toBeNull();
  });

  it('picks the pair side that matches the OS', () => {
    expect(themeForSystem('angkor-dusk', 'angkor-era', false)).toBe('angkor-dawn');
    expect(themeForSystem('angkor-dawn', 'angkor-era', true)).toBe('angkor-dusk');
    expect(themeForSystem('webstorm-light', 'webstorm', true)).toBe('webstorm-dark');
    expect(themeForSystem('webstorm-dark', 'webstorm', false)).toBe('webstorm-light');
  });

  it('provides complete effective palettes and derived swatches', () => {
    for (const theme of THEME_DEFINITIONS) {
      const palette = effectiveThemePalette(theme.id);
      for (const token of [
        'canvas',
        'island',
        'surface',
        'surface-raised',
        'foreground',
        'muted-foreground',
        'syntax-keyword',
        'syntax-string',
        'syntax-comment',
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
    for (const theme of THEME_DEFINITIONS) {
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

  it('keeps preset accents and a custom hex inside the readable band', () => {
    expect(ACCENTS.map((accent) => accent.id)).toEqual([
      'crimson',
      'gold',
      'jade',
      'turquoise',
      'sapphire',
      'indigo',
      'amethyst',
      'lotus',
    ]);
    expect(normalizeAccent('nope')).toBe('gold');
    expect(normalizeAccent('custom')).toBe('custom');
    expect(normalizeCustomAccent('#ABCDEF')).toBe('#abcdef');
    expect(normalizeCustomAccent('red')).toBeNull();
    expect(normalizeCustomAccent(null)).toBeNull();
    expect(resolveCustomAccent(null)).toBe(DEFAULT_CUSTOM_ACCENT);
    expect(customAccentTokens('#ff0000', 'dark')).toEqual({
      primary: '0 100% 50%',
      'primary-foreground': '0 90% 10%',
    });
    expect(customAccentTokens('#ff0000', 'light')).toEqual({
      primary: '0 100% 48%',
      'primary-foreground': '0 0% 100%',
    });
    expect(customAccentTokens('#000000', 'dark')).toEqual({
      primary: '0 0% 42%',
      'primary-foreground': '0 0% 8%',
    });
    expect(customAccentTokens('nope', 'dark')).toBeNull();
  });

  it('picks ink from the mixed primary plate, not the solid accent', () => {
    const onWhite = primaryForegroundScale('0 0% 0%', '0 0% 100%');
    const onBlack = primaryForegroundScale('0 0% 100%', '0 0% 0%');
    expect(onWhite?.[10]).toBe('0 0% 8%');
    expect(onWhite?.[90]).toBe('0 0% 100%');
    expect(onBlack?.[10]).toBe('0 0% 100%');
    expect(onBlack?.[90]).toBe('0 0% 8%');
    expect(primaryForegroundScale('nope', '0 0% 100%')).toBeNull();
  });

  it('paints a custom accent inline and clears it for a preset', () => {
    const root = document.createElement('html');
    root.className = 'light';
    applyAccent(root, 'custom', '#ff0000');
    expect(root.style.getPropertyValue('--primary')).toBe('0 100% 48%');
    expect(root.style.getPropertyValue('--accent')).toBe('0 100% 48%');
    expect(root.style.getPropertyValue('--primary-foreground-50')).toBe('0 0% 8%');
    expect(root.className).toBe('light');

    applyAccent(root, 'turquoise');
    expect(root.style.getPropertyValue('--primary')).toBe('');
    expect(root.style.getPropertyValue('--accent')).toBe('');
    expect(root.classList.contains('accent-turquoise')).toBe(true);

    applyAccent(root, 'gold');
    expect(root.classList.contains('accent-turquoise')).toBe(false);
    expect(root.style.getPropertyValue('--accent')).toBe('');
  });

  it('toggles line chrome without clearing the accent class', () => {
    const root = document.createElement('html');
    root.className = 'dark accent-jade';
    applyChrome(root, 'line');
    expect(root.classList.contains('chrome-line')).toBe(true);
    expect(root.classList.contains('accent-jade')).toBe(true);
    applyChrome(root, 'island');
    expect(root.classList.contains('chrome-line')).toBe(false);
    applyChrome(root, 'nope');
    expect(root.classList.contains('chrome-line')).toBe(false);
  });
});
