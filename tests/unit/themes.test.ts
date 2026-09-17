import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEMES, THEME_PAIRS, themeBase } from '../../apps/desktop/src/features/settings/store';

describe('WebStorm theme', () => {
  it('registers a selectable light and dark theme pair', () => {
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

  it('defines canvas, island, surface, text, and syntax tokens', () => {
    const css = readFileSync(join(import.meta.dir, '../../packages/design-system/src/themes.css'), {
      encoding: 'utf8',
    });
    for (const theme of ['light', 'dark']) {
      const block = css.match(
        new RegExp(`\\.theme-webstorm-${theme}\\s*\\{(?<tokens>[\\s\\S]*?)\\}`),
      )?.groups?.tokens;
      expect(block).toBeDefined();
      for (const token of [
        '--canvas',
        '--island',
        '--surface',
        '--surface-raised',
        '--foreground',
        '--muted-foreground',
        '--syntax-keyword',
        '--syntax-string',
        '--syntax-function',
        '--shadow-island',
      ]) {
        expect(block).toContain(token);
      }
    }
  });
});
