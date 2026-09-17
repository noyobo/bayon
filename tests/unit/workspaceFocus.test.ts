import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

describe('workspace focus ownership', () => {
  it('uses Tabster for plain horizontal composites', () => {
    const focus = read('packages/design-system/src/focus.tsx');
    const toolbar = read('apps/desktop/src/components/Toolbar.tsx');
    const status = read('apps/desktop/src/components/StatusBar.tsx');
    const tabs = read('packages/design-system/src/components/TabStrip.tsx');

    expect(focus).toContain('useArrowNavigationGroup');
    for (const source of [toolbar, status, tabs]) {
      expect(source).toContain('useArrowFocusGroup');
      expect(source).toContain("axis: 'horizontal'");
    }
  });

  it('keeps full keyboard owners outside Tabster navigation', () => {
    const editor = read('apps/desktop/src/features/editor/EditorPanel.tsx');
    const terminal = read('apps/desktop/src/features/terminal/TerminalPanel.tsx');

    expect(editor).toContain('useAppUncontrolledFocus');
    expect(terminal).toContain('useAppUncontrolledFocus');
  });

  it('keeps virtual list arrows local and removes cross-panel handoff', () => {
    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    const working = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');

    for (const source of [graph, working, details]) {
      expect(source).not.toContain('requestIslandNavigation');
      expect(source).not.toContain('data-island-mode');
      expect(source).not.toContain('data-island-composite');
    }
  });

  it('exposes explicit workspace destinations in Go to Panel', () => {
    const panels = read('apps/desktop/src/components/PanelsDialog.tsx');

    expect(panels).toContain('useAppFocusFinders');
    for (const id of ['graph', 'inspector', 'file-view', 'terminal']) {
      expect(panels).toContain(`focusWorkspaceRegion('${id}'`);
    }
  });

  it('lets Tab leave list items instead of traversing every row', () => {
    const source = read('apps/desktop/src/shared/useListFocus.ts');
    const itemHandler = source.slice(
      source.indexOf('const handleItemKeyDown'),
      source.indexOf('const getItemProps'),
    );

    expect(itemHandler).not.toContain("e.key === 'Tab'");
  });

  it('does not retain the geometry navigation engine', () => {
    const repositoryPage = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    const designSystem = read('packages/design-system/src/index.ts');

    expect(repositoryPage).not.toContain('IslandNavigationProvider');
    expect(designSystem).not.toContain('ISLAND_NAVIGATION_REQUEST');
    expect(designSystem).not.toContain('requestIslandNavigation');
  });
});
