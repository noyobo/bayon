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
    expect(menu.indexOf('compact')).toBeLessThan(
      menu.indexOf('onCloseAutoFocus={onCloseAutoFocus}'),
    );
  });

  it('file menus use FileMenuLabel inside compact chrome', () => {
    const files = [
      'features/diff/DiffPanel.tsx',
      'features/commit/WorkingCopyPanel.tsx',
      'features/inspector/CommitDetails.tsx',
    ];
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
  });

  it('sidebar and welcome right-clicks use ContextMenu', () => {
    const sidebar = read(root, 'features/sidebar/Sidebar.tsx');
    const welcome = read(root, 'features/repository/WelcomePage.tsx');
    expect(sidebar).toContain('<ContextMenu');
    expect(sidebar).toContain('<DropdownMenuSubject');
    expect(sidebar).not.toContain("position: 'fixed', left:");
    expect(welcome).toContain('<ContextMenu');
    expect(welcome).toContain('<DropdownMenuSubject');
  });
});
