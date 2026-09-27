import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('SwitchBranchPanel', () => {
  it('is a checkout list; show on graph and merge live in ⌘K', () => {
    const panel = readFileSync(
      join(root, 'apps/desktop/src/components/SwitchBranchPanel.tsx'),
      'utf8',
    );
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    const goTo = readFileSync(join(root, 'apps/desktop/src/components/PanelsDialog.tsx'), 'utf8');

    expect(panel).toContain('data-branch-switcher-open');
    expect(panel).toContain('PaletteShell');
    expect(panel).toContain('SwitchBranchDropdown');
    expect(panel).toContain('data-title-bar-branch-menu');
    expect(panel).toContain('Command.Input');
    expect(panel).toContain('PopoverContent');
    expect(panel).toContain('shouldFilter={false}');
    expect(panel).not.toContain('DropdownMenuItem');
    expect(panel).not.toContain("e.key !== 'ArrowDown'");
    expect(panel).not.toContain('Recent');
    expect(panel).not.toContain('Local branches');
    expect(panel).not.toContain('Create branch');
    expect(panel).not.toContain('recentBranches');
    expect(panel).not.toContain('Command.Group');
    expect(panel).not.toContain('Show on graph');
    expect(panel).not.toContain('Merge into current');
    expect(palette).toContain('heading="Branches manager"');
    expect(palette).toContain('Switch Branch');
    expect(palette).toContain('Create branch…');
    expect(palette).toContain("enterRefPicker('showOnGraph')");
    expect(palette).toContain("enterRefPicker('merge')");
    expect(palette).toContain("enterRefPicker('rebase')");
    expect(palette).toContain("enterRefPicker('squashMerge')");
    expect(palette).toContain("enterRefPicker('compare')");
    expect(palette).toContain('Show on graph…');
    expect(palette).toContain('Merge into current…');
    expect(palette).toContain('Rename branch…');
    expect(palette).toContain('Squash and merge into current…');
    expect(palette).toContain('Rebase current branch…');
    expect(palette).toContain('Compare to branch…');
    expect(palette).toContain('Compare on remote');
    expect(palette).toContain('Preview ${prNoun}');
    expect(palette).toContain('Discard all changes…');
    expect(palette).toContain('Update from');
    expect(palette).toContain('squashMergeOperation');
    const menu = readFileSync(join(root, 'apps/desktop/src/features/menu/menuHandler.ts'), 'utf8');
    expect(menu).toContain("ui.openPalette('merge')");
    expect(menu).toContain("ui.openPalette('rebase')");
    expect(menu).toContain('confirmDiscardAllChanges');
    expect(menu).not.toContain('Merge via drag-and-drop');
    const chip = readFileSync(join(root, 'apps/desktop/src/components/BranchChip.tsx'), 'utf8');
    expect(chip).toContain('title-bar-branch-chip');
    expect(chip).toContain('SwitchBranchDropdown');
    expect(chip).toContain('useState');
    expect(chip).not.toContain('setBranchSwitcherOpen');
    expect(chip).not.toContain("from 'cmdk'");
    const repoChip = readFileSync(
      join(root, 'apps/desktop/src/components/RepositoryChip.tsx'),
      'utf8',
    );
    const repoMenu = readFileSync(
      join(root, 'apps/desktop/src/components/SwitchRepositoryMenu.tsx'),
      'utf8',
    );
    const find = readFileSync(
      join(root, 'apps/desktop/src/features/graph/GraphFindBar.tsx'),
      'utf8',
    );
    const barrel = readFileSync(join(root, 'packages/design-system/src/index.ts'), 'utf8');
    expect(repoChip).toContain('SwitchRepositoryMenu');
    expect(repoChip).not.toContain("from 'cmdk'");
    expect(repoMenu).toContain('Command.Input');
    expect(repoMenu).toContain('PopoverContent');
    expect(find).toContain('Command.List');
    expect(find).toContain('onSearchKeyDown');
    expect(find).not.toContain('authorIndex');
    expect(find).not.toContain("addEventListener('keydown'");
    expect(barrel).not.toContain('popover');
    expect(goTo).toContain('Switch branch…');
    expect(palette).toContain('heading="Submodules"');
    expect(palette).toContain('submoduleUpdate');
  });
});

describe('PaletteItem', () => {
  it('styles disabled only when cmdk sets data-disabled=true', () => {
    const shell = readFileSync(join(root, 'apps/desktop/src/components/PaletteShell.tsx'), 'utf8');
    expect(shell).toContain('data-[disabled=true]:cursor-not-allowed');
    expect(shell).not.toContain('data-[disabled]:cursor-not-allowed');
    expect(shell).toContain('value={value ?? label}');
    expect(shell).toContain('data-[selected=true]:bg-list-selected');
    expect(shell).toContain('palette-icon');
    expect(shell).toContain('paletteDialogClass');
    expect(shell).toContain('contentClassName={paletteMotionClass}');
    expect(shell).toContain('overlayClassName={dialogScrimClass}');
    expect(shell).toContain('dialogMotionClass');
  });
});

describe('ManageStashesPanel', () => {
  it('wires palette open state and stash actions', () => {
    const panel = readFileSync(
      join(root, 'apps/desktop/src/components/ManageStashesPanel.tsx'),
      'utf8',
    );
    const store = readFileSync(join(root, 'apps/desktop/src/features/ui/store.ts'), 'utf8');
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );

    expect(store).toContain('stashesPanelOpen');
    expect(store).toContain('setStashesPanelOpen');
    expect(panel).toContain('data-stashes-panel-open');
    expect(panel).toContain('Manage stashes');
    expect(panel).toContain('Apply stash');
    expect(panel).toContain('Pop stash');
    expect(panel).toContain('Drop stash');
    expect(panel).toContain('Show on graph');
    expect(palette).toContain('Manage stashes…');
    expect(palette).toContain('setStashesPanelOpen(true)');
    const goTo = readFileSync(join(root, 'apps/desktop/src/components/PanelsDialog.tsx'), 'utf8');
    expect(goTo).toContain('Manage stashes…');
    expect(goTo).toContain('setStashesPanelOpen(true)');
  });
});

describe('ManageWorktreesPanel', () => {
  it('wires palette open state and worktree actions', () => {
    const panel = readFileSync(
      join(root, 'apps/desktop/src/components/ManageWorktreesPanel.tsx'),
      'utf8',
    );
    const store = readFileSync(join(root, 'apps/desktop/src/features/ui/store.ts'), 'utf8');
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );

    expect(store).toContain('worktreesPanelOpen');
    expect(store).toContain('setWorktreesPanelOpen');
    expect(panel).toContain('data-worktrees-panel-open');
    expect(panel).toContain('Manage worktrees');
    expect(panel).toContain('Switch to this worktree');
    expect(panel).toContain('Remove worktree');
    expect(panel).toContain('Prune missing worktrees');
    expect(palette).toContain('Manage worktrees…');
    expect(palette).toContain('setWorktreesPanelOpen(true)');
    const goTo = readFileSync(join(root, 'apps/desktop/src/components/PanelsDialog.tsx'), 'utf8');
    expect(goTo).toContain('Manage worktrees…');
    expect(goTo).toContain('setWorktreesPanelOpen(true)');
  });

  it('asks showsWip whether the current worktree is dirty', () => {
    const panel = readFileSync(
      join(root, 'apps/desktop/src/components/ManageWorktreesPanel.tsx'),
      'utf8',
    );
    // Hand-rolling the formula here dropped provisionalDirty, the same miss selectHome had.
    expect(panel).toContain('useRepo(showsWip)');
    expect(panel).not.toContain('status?.files.length');
  });
});

/** The lucide mark on the entry carrying `label`, as a JSX prop or a table row. */
function iconBeforeLabel(src: string, label: string): string {
  const idx =
    [`label="${label}"`, `label={\`${label}\`}`, `label: '${label}'`]
      .map((needle) => src.indexOf(needle))
      .find((at) => at > -1) ?? -1;
  if (idx === -1) throw new Error(`iconBeforeLabel: nothing labelled ${label}`);
  const slice = src.slice(Math.max(0, idx - 160), idx);
  const match = slice.match(/icon[=:]\s*\{?<(\w+)/);
  if (!match) throw new Error(`iconBeforeLabel: no icon ahead of ${label}`);
  return match[1];
}

describe('palette theme commands', () => {
  it('toggles the current pair from the command list', () => {
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    expect(palette).toContain('oppositeTheme(theme)');
    expect(palette).toContain('Switch to light theme');
    expect(palette).toContain('Switch to dark theme');
    expect(palette).toContain('setTheme(lightDarkTarget)');
    expect(palette).toContain('Follow system appearance');
    expect(palette).toContain('setFollowSystem(true)');
  });
});

describe('palette command icons', () => {
  it('does not reuse one lucide mark for unrelated commands', () => {
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    const goTo = readFileSync(join(root, 'apps/desktop/src/components/PanelsDialog.tsx'), 'utf8');
    const labels = [
      'Merge into current…',
      'Squash and merge into current…',
      'Compare to branch…',
      'Compare on remote',
      'Preview ${prNoun}',
      'Go to Panel…',
      'Color theme',
      'Follow system appearance',
      'Manage stashes…',
      'Stash changes…',
      'Manage worktrees…',
      'New worktree…',
      'Pull',
      'Fetch (with tags)',
      'Refresh',
      'View on remote',
      'Check for updates',
      'Documentation',
      'Report Issue…',
      'Toggle terminal',
      'Install command line tool',
      'Clone repository…',
    ];
    const icons = labels.map((label) => iconBeforeLabel(palette, label));
    expect(new Set(icons).size).toBe(labels.length);

    expect(iconBeforeLabel(goTo, 'Manage stashes…')).toBe(
      iconBeforeLabel(palette, 'Manage stashes…'),
    );
    expect(iconBeforeLabel(goTo, 'Stash changes…')).toBe(
      iconBeforeLabel(palette, 'Stash changes…'),
    );
    expect(iconBeforeLabel(goTo, 'New worktree…')).toBe(iconBeforeLabel(palette, 'New worktree…'));
    expect(iconBeforeLabel(goTo, 'Clone repository…')).toBe(
      iconBeforeLabel(palette, 'Clone repository…'),
    );
  });
});
