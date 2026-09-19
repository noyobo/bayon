import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BOOT_CANVAS_DARK,
  BOOT_ISLAND_DARK,
  BOOT_ISLAND_LIGHT,
  resolveBootIsland,
} from '../../apps/desktop/src/app/bootChromeDefaults';

describe('bootChromeDefaults', () => {
  it('keeps a contrasting island when provided', () => {
    expect(resolveBootIsland('#0e0b08', '#1e1813', 'dark')).toBe('#1e1813');
  });

  it('replaces missing or matching island with a swatch default', () => {
    expect(resolveBootIsland('#0e0b08', null, 'dark')).toBe(BOOT_ISLAND_DARK);
    expect(resolveBootIsland('#0e0b08', '#0e0b08', 'dark')).toBe(BOOT_ISLAND_DARK);
    expect(resolveBootIsland('#0E0B08', '#0e0b08', 'dark')).toBe(BOOT_ISLAND_DARK);
    expect(resolveBootIsland('#ede8de', null, 'light')).toBe(BOOT_ISLAND_LIGHT);
  });

  it('index.html and Rust share dusk/dawn defaults and contrast fallback', () => {
    const html = readFileSync(join(import.meta.dir, '../../apps/desktop/index.html'), 'utf8');
    expect(html).toContain(`DEFAULT_CANVAS_DARK = '${BOOT_CANVAS_DARK}'`);
    expect(html).toContain(`DEFAULT_ISLAND_DARK = '${BOOT_ISLAND_DARK}'`);
    expect(html).toContain('sameHex(island, bg)');
    expect(html).toContain(`var(--boot-canvas, ${BOOT_CANVAS_DARK})`);
    expect(html).toContain(`var(--boot-island, ${BOOT_ISLAND_DARK})`);

    const rust = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src-tauri/src/window_boot.rs'),
      'utf8',
    );
    expect(rust).toContain(`DEFAULT_CANVAS_DARK: &str = "${BOOT_CANVAS_DARK}"`);
    expect(rust).toContain(`DEFAULT_ISLAND_DARK: &str = "${BOOT_ISLAND_DARK}"`);
    expect(rust).toContain('fn ensure_island_contrast');
    expect(rust).toContain('fn default_launch_colors');
    // Skeleton is HTML plates — not native island drawing.
    expect(rust).not.toContain('NSView');
    expect(html).not.toContain('AppKit');
  });
});
