import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('Preview layout mode', () => {
  it('store has two layouts and the session surface defaults to Changes', () => {
    const store = readFileSync(join(root, 'apps/desktop/src/features/ui/store.ts'), 'utf8');
    expect(store).toContain("export type WorkspaceLayoutMode = 'standard' | 'preview'");
    expect(store).toContain("export type PreviewSurface = 'changes' | 'history'");
    expect(store).toContain("previewSurface: 'changes'");
    expect(store).toContain('previewHistoryOid: null');
    expect(store).toContain("workspaceLayout === 'preview'");
    expect(store).toContain("previewSurface: 'changes' as const");
    expect(store).not.toContain('previewSurface: state.previewSurface');
  });

  it('WorkspaceLayout paints Changes (2-col) and History (3-col) with shared left width', () => {
    const layout = readFileSync(
      join(root, 'apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    expect(layout).toContain('import { Activity');
    expect(layout).toContain('angkorgit-preview-cols-v2');
    expect(layout).toContain('angkorgit-preview-history-right-v1');
    expect(layout).toContain('previewHistorySplit');
    expect(layout).toContain("previewSurface === 'history' && !multiDiff");
    expect(layout).toContain('PreviewSurfaceTabs');
    expect(layout).toContain("workspaceLayout === 'preview'");
    expect(layout).toContain("mode={previewSurface === 'history' ? 'visible' : 'hidden'}");
    expect(layout).toContain('COLUMN_MIN_PX = 300');
    expect(layout).toContain('data-preview-surface=');
    expect(layout).toContain('<PreviewSurfaceTabs surface={previewSurface} />');
    // The Inspector-over-Graph Preview is gone; Standard is the only other shape.
    expect(layout).not.toContain('angkorgit-preview-left-v1');
    expect(layout).not.toContain('previewLeftRef');
  });

  it('PreviewSurfaceTabs is a Changes / History tablist with count badge', () => {
    const tabs = readFileSync(
      join(root, 'apps/desktop/src/features/ui/PreviewSurfaceTabs.tsx'),
      'utf8',
    );
    expect(tabs).toContain('role="tablist"');
    expect(tabs).toContain('role="tab"');
    expect(tabs).toContain('showChanges');
    expect(tabs).toContain('showHistory');
    expect(tabs).toContain("'WORKING COPY'");
    expect(tabs).toContain("'HISTORY'");
    expect(tabs).toContain('changeCount');
    expect(tabs).toContain('flex-1');
    expect(tabs).not.toContain('InspectorFileListTools');
  });

  it('the selected surface tab reads as the island; outer edges drop their shoulder', () => {
    const tabs = readFileSync(
      join(root, 'apps/desktop/src/features/ui/PreviewSurfaceTabs.tsx'),
      'utf8',
    );
    expect(tabs).toContain('flex h-10 w-full shrink-0 items-stretch bg-tab-gutter');
    // One alpha drives the gutter in both tab strips.
    expect(readFileSync(join(root, 'packages/design-system/src/tokens.css'), 'utf8')).toContain(
      '--tab-gutter-a',
    );
    expect(
      readFileSync(join(root, 'packages/design-system/src/tailwind-preset.ts'), 'utf8'),
    ).toContain("'tab-gutter': 'hsl(var(--canvas) / var(--tab-gutter-a))'");
    expect(tabs).toContain('rounded-t-island bg-island');
    expect(tabs).toContain("first && 'rounded-tl-none'");
    expect(tabs).toContain("last && 'rounded-tr-none'");
    expect(tabs).toContain('{selected && !first && <TabShoulder side="left" />}');
    expect(tabs).toContain('{selected && !last && <TabShoulder side="right" />}');
    // The sliding underline is gone — the tab shape is the selection.
    expect(tabs).not.toContain('translateX(');
    expect(tabs).not.toContain('h-px');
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

  it('Preview Changes hides Working copy PaneHeader', () => {
    const pane = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/WorkingCopyPane.tsx'),
      'utf8',
    );
    expect(pane).toContain('showHeader = true');
    expect(pane).toContain('InspectorFileListTools');
    const layout = readFileSync(
      join(root, 'apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    expect(layout).toContain('<WorkingCopyPane showHeader={false} />');
  });

  it('Preview Graph has no WIP row', () => {
    const graph = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    expect(graph).toContain('graphHasWipRow');
    expect(graph).toContain('{hasWip ? (');
    const follow = readFileSync(
      join(root, 'apps/desktop/src/features/graph/subjectFollow.ts'),
      'utf8',
    );
    expect(follow).toContain('graphHasWipRow');
  });

  it('menu and WIP route Preview surfaces', () => {
    const menu = readFileSync(join(root, 'apps/desktop/src/features/menu/menuHandler.ts'), 'utf8');
    expect(menu).toContain('showChanges()');
    expect(menu).toContain('showHistory()');
    expect(menu).not.toContain("workspaceLayout === 'preview'");
    // Only Standard paints the WIP row, so it carries no Preview branch of its own (#135).
    const wip = readFileSync(join(root, 'apps/desktop/src/features/graph/WipRow.tsx'), 'utf8');
    expect(wip).not.toContain("previewSurface === 'history'");
    expect(wip).toContain('select(null)');
  });

  it('History restore drops parked oids that left the graph', () => {
    const nav = readFileSync(
      join(root, 'apps/desktop/src/features/ui/workspaceNavigation.ts'),
      'utf8',
    );
    expect(nav).toContain('resolveHistoryRestoreOid');
    expect(nav).toContain('preview history restore skipped');
  });

  it('Go to Panel omits Graph on Preview Changes', () => {
    const panels = readFileSync(join(root, 'apps/desktop/src/components/PanelsDialog.tsx'), 'utf8');
    expect(panels).toContain('hideGraphFocus');
    expect(panels).toContain('hideInspectorFocus');
    expect(panels).toContain('focusableRegions');
  });
});
