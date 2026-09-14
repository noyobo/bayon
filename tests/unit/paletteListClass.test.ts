import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(import.meta.dir, '../../apps/desktop/src/components');

describe('paletteListClass', () => {
  it('sticks full-bleed group headings and clips the top border when stuck', () => {
    const shell = readFileSync(join(root, 'PaletteShell.tsx'), 'utf8');
    expect(shell).toContain('export const paletteListClass');
    expect(shell).toContain('sticky');
    expect(shell).toContain('top-[-1px]');
    expect(shell).toContain('border-t-0');
    expect(shell).toContain('border-b');
    expect(shell).toContain('[&_[cmdk-group]~[cmdk-group]>[cmdk-group-heading]]:border-t');
    expect(shell).not.toContain('border-y');
    expect(shell).toContain('bg-surface-overlay/95');
    expect(shell).toContain('backdrop-blur-sm');
    expect(shell).toContain('[&_[cmdk-item]]:mx-1.5');
    expect(shell).toContain('<Command.List className={paletteListClass}>');

    const palette = readFileSync(join(root, 'CommandPalette.tsx'), 'utf8');
    expect(palette).toContain("from './PaletteShell'");
    expect(palette).toContain('paletteListClass');
    expect(palette).not.toContain('[&_[cmdk-group-heading]]:px-2');
  });
});
