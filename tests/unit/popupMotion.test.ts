import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8');
}

function keyframes(preset: string, name: string): string {
  const start = preset.indexOf(`@keyframes ${name}`);
  const open = preset.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < preset.length; i++) {
    if (preset[i] === '{') depth += 1;
    else if (preset[i] === '}') {
      depth -= 1;
      if (depth === 0) return preset.slice(start, i + 1);
    }
  }
  return '';
}

describe('popup motion', () => {
  it('scales from the popper origin and does not restack transform', () => {
    const preset = read('packages/design-system/src/theme.css');
    const popupIn = keyframes(preset, 'popup-in');
    const popupOut = keyframes(preset, 'popup-out');

    expect(preset).toContain('--animate-popup-in:');
    expect(preset).toContain('--animate-popup-out:');
    expect(preset).not.toContain('--animate-slide-up:');
    expect(preset).not.toContain('@keyframes slide-up');
    expect(popupIn).toContain('scale: 0.96');
    expect(popupOut).toContain('scale: 0.96');
    expect(popupIn).not.toContain('transform:');
    expect(popupOut).not.toContain('transform:');

    const motion = read('packages/design-system/src/components/menuChrome.ts');
    expect(motion).toContain('origin-[var(--radix-popper-transform-origin)]');
    expect(motion).toContain('data-[state=open]:animate-popup-in');
    expect(motion).toContain('data-[state=closed]:animate-popup-out');

    for (const rel of [
      'packages/design-system/src/components/Popover.tsx',
      'packages/design-system/src/components/DropdownMenu.tsx',
      'packages/design-system/src/components/Select.tsx',
    ]) {
      const source = read(rel);
      expect(source, rel).toContain('popupMotionClass');
      expect(source, rel).not.toContain('animate-slide-up');
    }

    const menu = read('packages/design-system/src/components/DropdownMenu.tsx');
    const sub = menu.indexOf('DropdownMenuSubContent');
    expect(menu.indexOf('popupMotionClass')).toBeLessThan(sub);
    expect(menu.lastIndexOf('popupMotionClass')).toBeGreaterThan(sub);

    const reduced = read('apps/desktop/src/app/globals.css');
    expect(reduced).toContain('.reduce-motion .animate-popup-in');
    expect(reduced).toContain('.reduce-motion .animate-popup-out');
    expect(reduced).not.toContain('animate-slide-up');
  });
});
