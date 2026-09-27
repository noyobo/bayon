import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

/** tokens.css is the barrel. Values live in the files it imports. */
function readTokenSurface() {
  const entry = read('packages/design-system/src/tokens.css');
  const dir = join(root, 'packages/design-system/src');
  let surface = entry;
  for (const match of entry.matchAll(/@import\s+"(\.\/tokens\/[^"]+)"/g)) {
    surface += `\n${readFileSync(join(dir, match[1]), 'utf8')}`;
  }
  return { entry, surface };
}

describe('component role tokens', () => {
  it('groups tunable washes by control family in tokens.css', () => {
    const { entry, surface: tokens } = readTokenSurface();
    for (const file of [
      'brand.css',
      'font.css',
      'layout.css',
      'line.css',
      'button.css',
      'list.css',
      'menu.css',
      'field.css',
      'tab.css',
      'plate.css',
      'switch.css',
      'checkbox.css',
      'status.css',
      'shape.css',
      'opacity.css',
      'accent.css',
      'chrome.css',
      'diff.css',
      'syntax.css',
      'graph.css',
      'themes/line.css',
    ]) {
      expect(entry).toContain(`@import "./tokens/${file}"`);
    }
    expect(entry).not.toContain('--button-primary-bg:');
    const preset = read('packages/design-system/src/theme.css');
    for (const name of [
      '--button-radius',
      '--button-border-width',
      '--button-pad-x',
      '--button-primary-bg',
      '--button-primary-bg-hover',
      '--button-primary-bg-active',
      '--button-primary-bg-disabled',
      '--list-radius',
      '--list-bg-hover',
      '--list-bg-selected',
      '--list-bg-press',
      '--list-bg-solid',
      '--menu-radius',
      '--menu-item-bg-hover',
      '--menu-item-bg-checked',
      '--field-radius',
      '--field-border-width',
      '--field-bg',
      '--tab-radius',
      '--tab-bg-checked',
      '--plate-bg',
      '--switch-bg',
      '--switch-bg-checked',
      '--line-width',
      '--line',
      '--status-success',
      '--status-warning',
      '--status-error',
      '--status-failed',
      '--status-info',
      '--graph-0',
      '--graph-35',
    ]) {
      expect(tokens).toContain(`${name}:`);
    }
    expect(tokens).not.toContain('--menu-highlight');
    expect(tokens).toContain('--graph-35: 350 var(--graph-s) var(--graph-l)');
    expect(tokens).toContain('--graph-s: 72%');
    expect(tokens).toContain('--graph-l: 52%');
    expect(tokens).toContain('--graph-s: 54%');
    expect(tokens).toContain('--graph-l: 64%');
    expect(tokens).toContain('--accent: 32 93% 50%');
    expect(tokens).toContain('--button-primary-bg: var(--accent)');
    expect(tokens).toContain('--seam-size: 0.375rem');
    expect(tokens).toContain('--header-inset: 0.375rem');
    expect(tokens).toContain(':root.chrome-line');
    expect(tokens).toContain('--status-warning: 32 93% 50%');
    const lineChrome = read('packages/design-system/src/tokens/themes/line.css');
    const checkbox = read('packages/design-system/src/tokens/checkbox.css');
    expect(checkbox).toContain('--checkbox-bg-disabled: 218 8% 32%');
    expect(checkbox).toContain('--checkbox-bg-disabled: 220 8% 88%');
    expect(checkbox).toContain('background: hsl(var(--checkbox-bg-disabled))');
    expect(checkbox).not.toMatch(/\.checkbox:disabled\s*\{[^}]*opacity/);
    expect(lineChrome).toContain('--shadow-island: none');
    expect(lineChrome).not.toMatch(/\d+%/);
    for (const utility of [
      '--color-button-primary:',
      '--color-list-selected:',
      '--color-list-hover:',
      '--color-menu-item:',
      '--color-field-bg:',
      '--color-tab-active:',
      '--color-plate:',
    ]) {
      expect(preset).toContain(utility);
    }
  });
});
