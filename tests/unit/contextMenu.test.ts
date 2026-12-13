import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../apps/desktop/src');
const ds = join(import.meta.dir, '../../packages/design-system/src');

const read = (...parts: string[]) => readFileSync(join(...parts), 'utf8');

describe('Context menus share compact chrome', () => {
  it('design-system ContextMenu is compact and exposes a subject row', () => {
    const menu = read(ds, 'components/DropdownMenu.tsx');
    expect(menu).toContain('compact?: boolean');
    expect(menu).toContain('[&_[role=menuitem]]:text-xs');
    expect(menu).toContain('export function ContextMenu');
    expect(menu).toContain('export function DropdownMenuSubject');
    expect(menu).toContain('bg-menu-glass');
    expect(menu).toContain('backdrop-blur-popup');
    expect(menu).toContain('popupMotionClass');
    expect(menu).toContain("updatePositionStrategy={glass ? 'always' : undefined}");
    expect(menu).toContain('native.button !== 2');
    expect(menu).toContain('holdDismiss');
    expect(menu).toContain('setPoint({ x: native.clientX, y: native.clientY })');
    expect(menu).not.toContain('dialogMotionClass');
    expect(menu).not.toContain('animate-fade-in');
    expect(menu).not.toContain('backdrop-blur-xl');
    expect(read(ds, 'tokens/menu.css')).toContain('--popup-blur:');
    expect(read(ds, 'theme.css')).toContain('--backdrop-blur-popup: var(--popup-blur)');
    expect(menu).toContain('ContextMenuGlass.Provider');
    expect(menu).toContain('menuItemHighlightClass');
    expect(read(ds, 'components/Select.tsx')).toContain('menuItemHighlightClass');
    expect(read(ds, 'components/menuChrome.ts')).toContain('bg-menu-item');
    expect(read(ds, 'components/menuChrome.ts')).toContain('text-menu-item-fg');
    expect(read(ds, 'components/menuChrome.ts')).toContain(
      'aria-[disabled=true]:pointer-events-none',
    );
    expect(read(ds, 'components/menuChrome.ts')).not.toContain(
      'data-[disabled]:pointer-events-none',
    );
    expect(read(ds, 'tokens/menu.css')).toContain('--menu-item-bg-hover: var(--list-bg-selected)');
    expect(menu).not.toContain('data-[state=checked]:bg-menu-item-checked');
    expect(read(ds, 'tokens/menu.css')).toContain('--menu-radius:');
    expect(read(ds, 'tokens/menu.css')).not.toContain('--menu-highlight');
    expect(read(ds, 'theme.css')).toContain('--color-primary-foreground-50:');
    expect(menu.indexOf('compact')).toBeLessThan(
      menu.indexOf('onCloseAutoFocus={onCloseAutoFocus}'),
    );
  });

  it('file menus use FileMenuLabel inside compact chrome', () => {
    const files = ['features/commit/WorkingCopyPanel.tsx', 'features/inspector/CommitDetails.tsx'];
    for (const file of files) {
      const src = read(root, file);
      expect(src).toContain('<FileMenuLabel');
      expect(src).toMatch(/compact|<ContextMenu/);
      expect(src).not.toContain('fileMenuContentClass');
    }
    expect(read(root, 'components/FileMenuLabel.tsx')).toContain('FilePathLabel');
  });

  it('commit menus share CommitMenuLabel and Copy hash', () => {
    const graph = read(root, 'features/graph/CommitGraph.tsx');
    const history = read(root, 'features/history/FileHistoryPanel.tsx');
    const blame = read(root, 'features/blame/BlamePanel.tsx');
    const label = read(root, 'components/CommitMenuLabel.tsx');

    expect(label).toContain('DropdownMenuSubject');
    expect(label).toContain('GitCommitHorizontal');
    expect(label).toContain('Copy hash');

    for (const src of [graph, history, blame]) {
      expect(src).toContain('<ContextMenu');
      expect(src).toContain('<CommitMenuLabel');
      expect(src).toContain('<CopyCommitHashItem');
    }

    expect(graph).toContain('<Check /> Checkout commit (detached)');
    expect(graph).toContain('<DropdownMenuSubject');
    expect(graph.indexOf('<CommitMenuLabel')).toBeLessThan(
      graph.indexOf('Checkout commit (detached)'),
    );
    expect(graph.indexOf('Reset here (hard)')).toBeLessThan(graph.indexOf('<CopyCommitHashItem'));
    expect(graph).toContain('side="right"');
    expect(graph).toContain('Move the branch to this commit and keep every change staged.');
    expect(graph).toContain(
      'Copy this commit onto the current branch as a new commit. The original stays where it is.',
    );
    expect(graph).toContain(
      'Join this into the current branch with a merge commit, even when a fast-forward is possible.',
    );
  });

  it('welcome right-clicks use ContextMenu', () => {
    const welcome = read(root, 'features/repository/WelcomePage.tsx');
    expect(welcome).toContain('<ContextMenu');
    expect(welcome).toContain('<DropdownMenuSubject');
  });
});
