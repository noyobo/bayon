import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bootCanvas, bootIsland, bootScheme } from '../../apps/desktop/src/app/bootTheme';
import { prefersDarkForTheme } from '../../apps/desktop/src/app/systemScheme';

const pair = {
  background: '#111111',
  island: '#1a1a1a',
  followSystem: true,
  light: '#eeeeee',
  dark: '#222222',
  islandLight: '#ffffff',
  islandDark: '#333333',
  scheme: 'dark' as const,
};

describe('bootCanvas', () => {
  it('follows the OS when follow system is on', () => {
    expect(bootCanvas(pair, false)).toBe('#eeeeee');
    expect(bootCanvas(pair, true)).toBe('#222222');
  });

  it('keeps the chosen canvas when follow system is off', () => {
    expect(bootCanvas({ ...pair, followSystem: false }, true)).toBe('#111111');
    expect(bootCanvas({ ...pair, followSystem: false }, false)).toBe('#111111');
  });

  it('keeps the saved canvas when the pair sides are missing', () => {
    expect(bootCanvas({ background: '#abcdef', followSystem: true }, true)).toBe('#abcdef');
  });
});

describe('bootIsland', () => {
  it('follows the OS island pair when follow system is on', () => {
    expect(bootIsland(pair, false)).toBe('#ffffff');
    expect(bootIsland(pair, true)).toBe('#333333');
  });

  it('keeps the locked island when follow system is off', () => {
    expect(bootIsland({ ...pair, followSystem: false }, true)).toBe('#1a1a1a');
  });

  it('falls back to canvas pair when island pair is missing', () => {
    expect(
      bootIsland(
        {
          background: '#111111',
          followSystem: true,
          light: '#eeeeee',
          dark: '#222222',
        },
        true,
      ),
    ).toBe('#222222');
  });
});

describe('bootScheme', () => {
  it('tracks the OS when follow system is on', () => {
    expect(bootScheme(pair, true)).toBe('dark');
    expect(bootScheme(pair, false)).toBe('light');
  });

  it('keeps the locked scheme when follow system is off', () => {
    expect(bootScheme({ ...pair, followSystem: false, scheme: 'light' }, true)).toBe('light');
    expect(bootScheme({ ...pair, followSystem: false, scheme: 'dark' }, false)).toBe('dark');
  });
});

describe('prefersDarkForTheme', () => {
  it('uses the native window theme when matchMedia still reports the pin', () => {
    expect(prefersDarkForTheme('dark', false)).toBe(true);
    expect(prefersDarkForTheme('light', true)).toBe(false);
  });

  it('uses the media query when the window has no theme', () => {
    expect(prefersDarkForTheme(null, true)).toBe(true);
    expect(prefersDarkForTheme(null, false)).toBe(false);
  });
});

describe('setFollowSystem', () => {
  it('does not choose the pair from the pinned media query', () => {
    const store = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/settings/store.ts'),
      'utf8',
    );
    expect(store).not.toContain('prefers-color-scheme: dark');
    const app = readFileSync(join(import.meta.dir, '../../apps/desktop/src/app/App.tsx'), 'utf8');
    expect(app).toContain('releaseToSystemTheme');
    expect(app).toContain('themeForSystem(latest.theme, latest.themePairId, prefersDark)');
    expect(app).not.toContain('mediaQuery.matches');
  });

  it('unlocks the native window theme while following the OS', () => {
    const boot = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/app/bootTheme.ts'),
      'utf8',
    );
    expect(boot).toContain('setTheme(followSystem ? null : scheme)');
    expect(boot).not.toContain('root.style.background');
  });
});
