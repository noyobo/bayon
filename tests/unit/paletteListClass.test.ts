import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(import.meta.dir, '../../apps/desktop/src/components');

describe('paletteListClass', () => {
  it('keeps group headings faint and in the scroll, not sticky', () => {
    const shell = readFileSync(join(root, 'PaletteShell.tsx'), 'utf8');
    expect(shell).toContain('export const paletteListClass');
    expect(shell).not.toContain('[&_[cmdk-group-heading]]:sticky');
    expect(shell).not.toContain('[&_[cmdk-group-heading]]:uppercase');
    expect(shell).not.toContain('[&_[cmdk-group-heading]]:font-semibold');
    expect(shell).toContain('[&_[cmdk-group-heading]]:text-faint');
    expect(shell).toContain('[&_[cmdk-group-heading]]:font-normal');
    expect(shell).toContain('<Command.List className={paletteListClass}>');
    expect(shell).toContain('numbered');
    expect(shell).toContain('visiblePaletteItems');
    expect(shell).toContain('paletteVisibleItemSelector');

    const palette = readFileSync(join(root, 'CommandPalette.tsx'), 'utf8');
    expect(palette).toContain("from './PaletteShell'");
    expect(palette).not.toContain('paletteListClass');
    expect(palette).toContain('numbered');
    expect(palette).not.toContain('QuickKeyItems');
    expect(palette).toContain('visiblePaletteItems');

    const goTo = readFileSync(join(root, 'PanelsDialog.tsx'), 'utf8');
    expect(goTo).toContain('numbered');
    expect(goTo).not.toContain('QuickKeyItems');
  });
});
