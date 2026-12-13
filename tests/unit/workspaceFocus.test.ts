import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectOrder, sliceBetween } from '../sourceOrder';

const read = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');

describe('workspace focus ownership', () => {
  it('keeps Tabster off the strips that paint with the workspace', () => {
    const toolbar = read('apps/desktop/src/components/Toolbar.tsx');
    const status = read('apps/desktop/src/components/StatusBar.tsx');
    const tabs = read('packages/design-system/src/components/TabStrip.tsx');
    const arrows = read('packages/design-system/src/lib/arrowGroup.ts');

    expect(arrows).toContain('ArrowLeft');
    expect(arrows).not.toContain('el.tabIndex');
    expect(arrows).not.toContain('@fluentui/react-tabster');
    for (const source of [toolbar, status, tabs]) {
      expect(source).toContain('useArrowFocusGroup');
      expect(source).toContain("axis: 'horizontal'");
      expect(source).not.toContain('@fluentui/react-tabster');
      expect(source).not.toContain("from '../focus'");
    }
  });

  it('keeps full keyboard owners outside Tabster navigation', () => {
    const editor = read('apps/desktop/src/features/editor/EditorPanel.tsx');
    const terminal = read('apps/desktop/src/features/terminal/TerminalPanel.tsx');

    expect(editor).toContain('useAppUncontrolledFocus');
    expect(terminal).toContain('useAppUncontrolledFocus');
  });

  it('keeps graph scope arrows on the filter field', () => {
    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    const menu = read('apps/desktop/src/features/graph/GraphScopeMenu.tsx');

    expect(graph).not.toContain("from 'cmdk'");
    expect(graph).toContain("import('./GraphScopeMenu')");
    expect(graph).not.toContain('onGraphMenuKeyDown');
    expect(menu).toContain('Command.Input');
    expect(menu).toContain('autoFocus');
    expect(menu).toContain('shouldFilter={false}');
    expect(menu).not.toContain('graphMenuCursor');
    expect(menu).not.toContain('aria-activedescendant');
    expectOrder(graph, 'aria-label="Clear commit selection"', 'aria-label="Commits"');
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
    const itemHandler = sliceBetween(source, 'const handleItemKeyDown', 'const getItemProps');

    expect(itemHandler).not.toContain("e.key === 'Tab'");
  });

  it('does not retain the geometry navigation engine', () => {
    const repositoryPage = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    const designSystem = read('packages/design-system/src/index.ts');

    expect(repositoryPage).not.toContain('IslandNavigationProvider');
    expect(designSystem).not.toContain('ISLAND_NAVIGATION_REQUEST');
    expect(designSystem).not.toContain('requestIslandNavigation');
  });

  it('traps the conflict resolver without a scrim', () => {
    const conflict = read('apps/desktop/src/features/conflicts/ConflictResolver.tsx');

    expect(conflict).toContain('<DialogSurface');
    expect(conflict).not.toContain('@radix-ui/react-dialog');
    expect(conflict).toContain('onEscapeKeyDown');
    expect(conflict).toContain('onOpenAutoFocus');
    expect(conflict).not.toContain('dialogScrimClass');
    expect(conflict).not.toContain('dialogMotionClass');
  });

  it('keeps content clear of inset focus frames', () => {
    const palette = read('apps/desktop/src/components/PaletteShell.tsx');
    const conflict = read('apps/desktop/src/features/conflicts/ConflictResolver.tsx');
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    const terminal = read('apps/desktop/src/features/terminal/TerminalPanel.tsx');
    const dialog = read('packages/design-system/src/components/Dialog.tsx');
    const misc = read('packages/design-system/src/components/misc.tsx');
    const tabs = read('packages/design-system/src/components/TabStrip.tsx');

    expect(palette).toContain('fieldChromeClass');
    expect(palette).toContain('h-9 w-full pl-3');
    expect(palette).toContain('focus-visible:ring-inset');
    expect(conflict).toContain('bg-transparent px-1 py-0');
    expect(details).toContain('break-words rounded-shape px-2.5 py-2');
    expect(terminal).toContain('terminal-host h-full min-h-0 p-1.5');
    expect(dialog).toContain('rounded-shape bg-surface-raised p-dialog-close text-muted');
    expect(misc).toContain(
      'focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset',
    );
    expect(tabs).toContain('items-center gap-1.5 rounded-shape px-1 focus-visible:outline-none');
  });

  it('does not draw inset frames over inline link text', () => {
    const globals = read('apps/desktop/src/app/globals.css');

    expect(globals).toContain(':where(button, [role="button"][tabindex="0"]):focus-visible');
    expect(globals).toContain(':where(a[href]):focus-visible');
    expect(globals).toContain('background: hsl(var(--primary) / 0.15)');
  });

  it('keeps Working Copy selected while external repository changes refresh', () => {
    const source = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    const handleChange = sliceBetween(
      source,
      'const handleChange = async () => {',
      'void ipc.watchRepo(repoPath)',
    );

    expect(handleChange).toContain('if (graph.selectedOid === null) graph.select(null)');
    expectOrder(handleChange, 'graph.select(null)', 'await ipc.refFingerprint(repoPath)');
  });

  it('does not clear Tip Frame selection on the first mount of a repo', () => {
    const source = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    expect(source).toContain(
      'const switched = lastRepoPath.current !== null && lastRepoPath.current !== repoPath',
    );
    expect(source).toContain('if (switched) {');
    expect(source).toContain('useGraph.getState().select(null)');
    // Opening must not re-bind the repo-changed listener (double-unlisten crash).
    const watchEffect = sliceBetween(source, 'void ipc.watchRepo(repoPath)', 'const repoRemotes');
    expect(watchEffect).toContain('// `opening` must not be here');
  });

  it('opens the first Working Copy file when status lands with no selection', () => {
    const source = read('apps/desktop/src/features/commit/WorkingCopyPanel.tsx');
    expect(source).toContain('const wantFirstFile = useRef(true)');
    expect(source).toContain('firstFileOpenDecision');
    expect(source).toContain('subjectOwns: useGraph.getState().selectedOid === null');
    expect(source).toContain('if (first) showDiff(first)');
  });

  it('keeps the file dock full height while Diff loads', () => {
    const layout = read('apps/desktop/src/features/ui/WorkspaceLayout.tsx');
    const diff = read('apps/desktop/src/features/diff/DiffPanel.tsx');
    const viewer = read('apps/desktop/src/features/diff/render/VirtualDiff.tsx');
    const diffHost = sliceBetween(layout, 'if (dockTarget)', 'if (empty)');
    expect(diffHost).toContain('fallback={<div className="h-full" />}');
    expect(diffHost).not.toContain('PaneFallback');
    expect(diff).not.toContain('Spinner');
    expect(diff).toContain('<div className="h-full" />');
    expect(viewer).toContain('frameStyle(total)');
    expect(viewer).not.toContain('height: 1');
  });

  it('makes Tauri event unlistens safe to call twice', () => {
    const ipc = read('apps/desktop/src/core/ipc.ts');
    const listenFn = sliceBetween(ipc, 'export async function listen(', 'const delay');
    expect(listenFn).toContain('let active = true');
    expect(listenFn).toContain('if (!active) return');
  });

  it('leaves Escape to the terminal, then unwinds the overlays', () => {
    const source = read('apps/desktop/src/features/repository/RepositoryPage.tsx');
    // The terminal keeps its own keys (1d8c0a8a); global Escape unwinds overlays.
    expect(source).not.toContain('if (ui.terminalOpen) ui.toggleTerminal();');
    expect(source).toContain("else if (ui.fileView?.kind === 'preview') ui.closeFilePreview();");
  });
});
