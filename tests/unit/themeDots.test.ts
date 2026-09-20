import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('ThemeDots', () => {
  it('renders a radiogroup of pair dots with light/dark controls', () => {
    const dots = readFileSync(
      join(root, 'apps/desktop/src/features/settings/ThemeDots.tsx'),
      'utf8',
    );
    const dialog = readFileSync(
      join(root, 'apps/desktop/src/features/settings/SettingsDialog.tsx'),
      'utf8',
    );

    expect(dots).toContain('role="radiogroup"');
    expect(dots).toContain('role="radio"');
    expect(dots).toContain('aria-checked');
    expect(dots).toContain('aria-label={`Theme: ${pair.label}`}');
    expect(dots).toContain('useArrowFocusGroup');
    expect(dots).toContain('THEME_PAIRS.map');
    expect(dots).toContain('setThemePair');
    expect(dots).toContain('followSystem');
    expect(dots).toContain('aria-disabled={followSystem');
    expect(dots).toContain('setTheme(activePair.light)');
    expect(dots).toContain('setTheme(activePair.dark)');

    expect(dialog).toContain('<ThemeDots />');
    expect(dialog).not.toContain('THEME_PAIRS.map');
    expect(dialog).not.toContain('No light variant');
  });
});
