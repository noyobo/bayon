import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(import.meta.dir, '../../apps/desktop/src/components');

describe('paletteListClass', () => {
  it('marks the current enabled option across standard and custom palette rows', () => {
    const shell = readFileSync(join(root, 'PaletteShell.tsx'), 'utf8');
    const theme = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/theme.css'),
      'utf8',
    );
    const tokens = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/tokens/menu.css'),
      'utf8',
    );
    expect(shell).toContain('palette-selection max-h-');
    expect(theme).toContain('@apply menu-selection');
    expect(theme).toContain('[data-selected="true"]');
    expect(theme).toContain(':not([data-disabled="true"])');
    expect(theme).toContain('&[data-highlighted]:not([data-disabled])');
    expect(theme).toContain('pointer-events: none');
    expect(tokens).toContain('--menu-selection-marker: hsl(var(--accent))');
    expect(tokens).toContain('--menu-item-bg-hover: var(--list-bg-selected)');
    expect(tokens).toContain('--menu-item-bg-active: var(--list-bg-selected)');
    const recents = readFileSync(join(root, 'RecentReposDialog.tsx'), 'utf8');
    expect(recents).toContain('data-[selected=true]:bg-list-selected');
    expect(recents).not.toContain('data-[selected=true]:bg-list-solid');
    const menuChrome = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/components/menuChrome.ts'),
      'utf8',
    );
    expect(menuChrome).toContain("'menu-selection'");
    for (const panel of ['SwitchRepositoryMenu', 'SwitchBranchPanel']) {
      expect(readFileSync(join(root, `${panel}.tsx`), 'utf8')).toContain(
        'className={menuItemClass}',
      );
    }
    for (const panel of ['CommandPalette', 'RecentReposDialog', 'SwitchBranchPanel']) {
      expect(readFileSync(join(root, `${panel}.tsx`), 'utf8')).toContain('<PaletteShell');
    }
  });

  it('shares selection paint in management panels and the popup file picker', () => {
    for (const panel of ['ManageTagsPanel', 'ManageStashesPanel', 'ManageWorktreesPanel']) {
      const source = readFileSync(join(root, `${panel}.tsx`), 'utf8');
      expect(source).toContain('<PaletteShell');
      expect(source).toContain('data-[selected=true]:bg-list-selected');
      expect(source).not.toContain('data-[selected=true]:bg-list-solid');
    }
    const picker = readFileSync(join(root, '../features/diff/MultiDiffFilePicker.tsx'), 'utf8');
    expect(picker).toContain('<PopoverContent');
    expect(picker).toContain('menu-selection flex');
    expect(picker).toContain('data-selected={focus.activeIndex === i}');
    expect(picker).toContain("focus.activeIndex === i && 'bg-list-selected'");
    expect(picker).not.toContain('hover:bg-list-hover');
  });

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
