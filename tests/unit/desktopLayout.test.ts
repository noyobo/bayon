import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('Desktop layout mode', () => {
  it('store accepts desktop mode and session surface defaults to Changes', () => {
    const store = readFileSync(join(root, 'apps/desktop/src/features/ui/store.ts'), 'utf8');
    expect(store).toContain("export type WorkspaceLayoutMode = 'standard' | 'preview' | 'desktop'");
    expect(store).toContain("export type DesktopSurface = 'changes' | 'history'");
    expect(store).toContain("desktopSurface: 'changes'");
    expect(store).toContain('desktopHistoryOid: null');
    expect(store).toContain("workspaceLayout === 'desktop'");
    expect(store).toContain("desktopSurface: 'changes' as const");
    expect(store).not.toContain('desktopSurface: state.desktopSurface');
  });

  it('WorkspaceLayout paints Changes (2-col) and History (3-col) with shared left width', () => {
    const layout = readFileSync(
      join(root, 'apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    expect(layout).toContain('import { Activity');
    expect(layout).toContain('angkorgit-desktop-cols-v1');
    expect(layout).toContain('angkorgit-desktop-history-right-v1');
    expect(layout).toContain('DesktopSurfaceTabs');
    expect(layout).toContain("workspaceLayout === 'desktop'");
    expect(layout).toContain("mode={desktopSurface === 'history' ? 'visible' : 'hidden'}");
    expect(layout).toContain('DESKTOP_LEFT_MIN_PX = 320');
    expect(layout).toContain('data-desktop-surface=');
    expect(layout).toContain('<DesktopSurfaceTabs surface={desktopSurface} />');
  });

  it('DesktopSurfaceTabs is a Changes / History tablist with count badge', () => {
    const tabs = readFileSync(
      join(root, 'apps/desktop/src/features/ui/DesktopSurfaceTabs.tsx'),
      'utf8',
    );
    expect(tabs).toContain('role="tablist"');
    expect(tabs).toContain('role="tab"');
    expect(tabs).toContain('switchDesktopSurface');
    expect(tabs).toContain("'CHANGES'");
    expect(tabs).toContain("'HISTORY'");
    expect(tabs).toContain('PaneHeader');
    expect(tabs).toContain('changeCount');
    expect(tabs).toContain('flex-1');
    expect(tabs).toContain('translateX(');
    expect(tabs).toContain('w-1/2');
    expect(tabs).toContain('h-px');
    expect(tabs).not.toContain('InspectorFileListTools');
  });

  it('Working Copy list header hosts filter/tree tools left of Discard', () => {
    const wc = readFileSync(
      join(root, 'apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    expect(wc).toContain('InspectorFileListTools');
    const toolsAt = wc.indexOf('<InspectorFileListTools');
    const discardAt = wc.indexOf('Discard all changes');
    expect(toolsAt).toBeGreaterThan(-1);
    expect(discardAt).toBeGreaterThan(toolsAt);
  });

  it('Desktop Changes hides Working copy PaneHeader', () => {
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/Inspector.tsx'),
      'utf8',
    );
    expect(inspector).toContain('hideWorkingCopyChrome');
    expect(inspector).toContain("workspaceLayout === 'desktop' && !inspectorOid");
    expect(inspector).toContain('InspectorFileListTools');
  });

  it('Desktop Graph has no WIP row', () => {
    const graph = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    expect(graph).toContain("workspaceLayout !== 'desktop'");
    expect(graph).toContain('{hasWip ? (');
    const store = readFileSync(join(root, 'apps/desktop/src/features/graph/store.ts'), 'utf8');
    expect(store).toContain("workspaceLayout === 'desktop'");
    expect(store).toContain('WIP lives on the Changes tab');
  });

  it('menu and WIP route Desktop surfaces', () => {
    const menu = readFileSync(join(root, 'apps/desktop/src/features/menu/menuHandler.ts'), 'utf8');
    expect(menu).toContain("ui.workspaceLayout === 'desktop'");
    expect(menu).toContain("switchDesktopSurface('changes')");
    expect(menu).toContain("switchDesktopSurface('history')");
    const wip = readFileSync(join(root, 'apps/desktop/src/features/graph/WipRow.tsx'), 'utf8');
    expect(wip).toContain("desktopSurface === 'history'");
    expect(wip).toContain("switchDesktopSurface('changes')");
  });

  it('Go to Panel omits Graph on Desktop Changes', () => {
    const panels = readFileSync(join(root, 'apps/desktop/src/components/PanelsDialog.tsx'), 'utf8');
    expect(panels).toContain('hideGraphFocus');
    expect(panels).toContain("desktopSurface === 'changes'");
  });
});
