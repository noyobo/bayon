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
    expect(panel).toContain('DropdownMenuContent');
    expect(panel).toContain('Recent');
    expect(panel).toContain('Local branches');
    expect(panel).toContain('Remotes');
    expect(panel).toContain('Create branch…');
    expect(panel).toContain('recentBranches');
    expect(panel).not.toContain('PaletteShell');
    expect(panel).not.toContain('Show on graph');
    expect(panel).not.toContain('Merge into current');
    expect(panel).not.toContain('Create branch here');
    expect(palette).toContain('Switch Branch');
    expect(palette).toContain("enterRefPicker('showOnGraph')");
    expect(palette).toContain("enterRefPicker('merge')");
    expect(palette).toContain('Show on graph…');
    expect(palette).toContain('Merge into current…');
    const chip = readFileSync(join(root, 'apps/desktop/src/components/BranchChip.tsx'), 'utf8');
    expect(chip).toContain('title-bar-branch-chip');
    expect(chip).toContain('<SwitchBranchPanel');
    expect(chip).toContain('DropdownMenu');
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
});
