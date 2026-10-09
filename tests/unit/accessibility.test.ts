import { describe, expect, it } from 'bun:test';
import { expectOrder } from '../sourceOrder';

/**
 * Accessibility unit tests
 *
 * These tests catch common accessibility issues that would otherwise
 * only be caught by slower E2E tests. They provide fast feedback during
 * development.
 */

describe('Accessibility - Interactive elements must have proper ARIA roles', () => {
  it('FileRow component structure', () => {
    // Read the actual component file to verify structure
    const fs = require('fs');
    const path = require('path');
    const fileRowPath = path.join(
      __dirname,
      '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx',
    );
    const content = fs.readFileSync(fileRowPath, 'utf8');

    // Verify FileRow has role="button"
    expect(content).toContain('role="button"');

    // The list shell is not a tab stop. Row checkboxes are. A silent shell
    // in front of them is an empty beat (WKWebView also focus-scrolls a
    // tabindex row by a subpixel).
    expect(content).toContain('aria-label="Changed files"');
    const filesShell = content.slice(
      content.indexOf('aria-label="Changed files"') - 80,
      content.indexOf('aria-label="Changed files"'),
    );
    expect(filesShell).toContain('tabIndex={-1}');
    expect(content).not.toContain('data-focus-ring');
    expect(content).toContain(
      'onPointerDown={() => listTabRef.current?.focus({ preventScroll: true })}',
    );
    expect(content).not.toContain('tabIndex={0}\n      aria-label={file.path}');

    // Verify it has aria-label
    expect(content).toContain('aria-label');

    // Verify it handles keyboard events
    expect(content).toContain('onKeyDown');
  });

  it('FileListRow does not cancel pointerdown (that drops click in WebKit)', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/FileListRow.tsx'),
      'utf8',
    );
    expect(src).not.toContain('preventDefault');
  });

  it('welcome does not steal clicks', () => {
    const fs = require('fs');
    const path = require('path');
    const welcome = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/repository/WelcomePage.tsx'),
      'utf8',
    );
    expect(welcome).toContain('no-drag');
    expect(welcome).toContain('h-[38px]');
  });

  it('BlamePanel identifies its mode accessibly without repeating revision chrome', () => {
    const fs = require('fs');
    const path = require('path');
    const blamePanelPath = path.join(
      __dirname,
      '../../apps/desktop/src/features/blame/BlamePanel.tsx',
    );
    const content = fs.readFileSync(blamePanelPath, 'utf8');

    expect(content).toContain('`Blame of ${target.path}`');
    expect(content).toContain('<FileViewIdentity path={target.path} />');
    expect(content).toContain('select-text');
    expect(content).toContain('aria-label="Copy error"');
    expect(content).toContain('aria-label="Resize blame columns"');
    expect(content).toContain('useDefaultLayout');
    expect(content).not.toContain('y: 6');
    expect(content).toContain(') : !blame ? (');
    expect(content).not.toContain('top-10');
    expect(content).not.toContain('Show Blame');
    expect(content).toContain('lineWindow');
  });

  it('FileActionsMenu has Blame and File history items', () => {
    const fs = require('fs');
    const path = require('path');
    const menuPath = path.join(
      __dirname,
      '../../apps/desktop/src/features/file-actions/FileActionsMenu.tsx',
    );
    const content = fs.readFileSync(menuPath, 'utf8');

    // Verify Blame menu item exists
    expect(content).toMatch(/<UserRoundSearch.*Blame/s);
    expect(content).toContain("fileMenuItemDisabled('blame', folder, blameDisabled)");
    expect(content).toContain("fileMenuItemDisabled('history', folder)");
    expect(content).toContain("fileMenuItemDisabled('remote', folder, !forgeFileUrl)");

    // Verify File history menu item exists
    expect(content).toMatch(/<Clock.*File history/s);
    expect(content).toContain('<EditorIcon id={externalEditor} />');
    expect(content).toContain('Blame at this commit');
    expectOrder(content, 'Blame at this commit', '<Clock /> File history', 'getRevealLabel()');
    expectOrder(content, 'Copy Relative File Path', 'View on Remote');
    expect(content).not.toContain('separatorBefore');
  });

  it('WorkingCopyPanel does not duplicate Blame menu items', () => {
    const fs = require('fs');
    const path = require('path');
    const panelPath = path.join(
      __dirname,
      '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx',
    );
    const content = fs.readFileSync(panelPath, 'utf8');

    // Count occurrences of standalone Blame menu items
    // (not inside FileActionsMenu component)
    const blameMenuPattern = /<DropdownMenuItem[^>]*onClick.*openBlame/g;
    const matches = content.match(blameMenuPattern);

    // Should not have standalone Blame menu items
    // (all should be through FileActionsMenu)
    expect(matches).toBeFalsy();
    expect(content).toContain('fileViewFollowMode(further)');
  });

  it('CommitDetails file menu does not duplicate Inspect items', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    expect(src).toContain('blameAtOid={commit.oid}');
    expect(src).not.toMatch(/<History \/> File history/);
    expect(src).not.toMatch(/Blame at this commit/);
    expect(src).toContain('<ChevronDown');
    expect(src).toContain('<ChevronRight');
    expect(src).not.toContain('transition-transform');
    expect(src).not.toContain('transition-opacity');
    expect(src).not.toContain('FileRowChevron');
  });
});

describe('Accessibility - workspace layouts', () => {
  it('StatusBar toggles Standard and Preview; Settings and ⌘K do not', () => {
    const fs = require('fs');
    const path = require('path');
    const settings = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/settings/SettingsDialog.tsx'),
      'utf8',
    );
    const statusBar = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/StatusBar.tsx'),
      'utf8',
    );
    const palette = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    const store = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/ui/store.ts'),
      'utf8',
    );
    expect(settings).not.toContain('aria-label="Standard layout"');
    expect(settings).not.toContain('aria-label="Preview layout"');
    expect(statusBar).toContain('aria-label="Reset layout"');
    expect(statusBar).not.toContain('aria-label="Standard layout"');
    expect(statusBar).not.toContain('aria-label="Preview layout"');
    expect(statusBar).not.toContain('aria-pressed');
    expect(statusBar).not.toContain('Columns3');
    expect(statusBar).toContain('PanelLeft');
    expect(statusBar).not.toContain('PanelsRightBottom');
    expect(
      statusBar.match(/flex size-5(?: shrink-0)? select-none items-center justify-center/g),
    ).toHaveLength(2);
    expect(palette).not.toContain('Standard layout');
    expect(palette).not.toContain('Preview layout');
    expect(store).not.toContain("workspaceLayout: 'standard'");
    expect(store).toContain('resetWorkspaceLayout');
    expect(store).toContain('workspaceLayoutResetRequest');
    expect(store).not.toContain('workspaceLayout: state.workspaceLayout');
  });

  it('the workspace is Changes / History', () => {
    const fs = require('fs');
    const path = require('path');
    const layout = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    const toolbar = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/Toolbar.tsx'),
      'utf8',
    );
    expect(layout).not.toContain('PreviewGraphSlot');
    expect(layout).not.toContain('<Sidebar />');
    expect(layout).toContain('IslandPanel');
    expect(layout).toContain('px-island pt-island');
    expect(layout).toContain("!terminalOpen && 'pb-island'");
    expect(layout).not.toContain('bg-canvas');
    expect(toolbar).toContain('useArrowFocusGroup');
    expect(toolbar).toContain('mx-island flex shrink-0');
    expect(toolbar).toContain('rounded-b-island bg-island');
    expect(toolbar).toContain('p-toolbar');
    expect(toolbar).not.toContain('flex h-12');
    expect(layout).toContain('id="graph" label="Commit graph"');
    expect(layout).toContain('id="inspector" label="Inspector"');
    expect(layout).toContain('has-[[data-dock-ready]]:bg-island');
    expect(layout).toContain('has-[[data-dock-ready]]:shadow-island');
    expect(layout).not.toContain("dockEmpty ? 'bg-transparent shadow-none'");
    const diffPanel = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    expect(diffPanel).toContain(
      'if (loading && !paint && !loadError) return <div className="h-full" />',
    );
    expect(diffPanel).toContain('data-dock-ready');
    expect(layout).toContain('id="terminal" label="Terminal"');
    expect(layout).not.toContain('present && !open');
    expect(layout).not.toContain('ViewTransition');
    expect(layout).not.toContain('framer-motion');
    expect(layout).not.toContain('onAnimationEnd');
    expect(layout).toContain('useDefaultLayout');
    expect(layout).toContain('useGroupRef');
    expect(layout).toContain('onlySaveAfterUserInteractions');
    expect(layout).not.toContain('standardColsRef');
    expect(layout).toContain('groupRef={previewColsRef}');
    expect(layout).toContain('groupRef={previewHistoryRightRef}');
    expect(layout).toContain('fileListRef.current.resize(FILE_LIST_PX)');
    expect(layout).toContain('inspectorRef.current.resize(INSPECTOR_PX)');
    expect(layout).toContain('FILE_LIST_PX = 400');
    expect(layout).toContain('INSPECTOR_PX = 360');
    expect(layout).toContain('onLayoutChanged={onMainLayoutChanged}');
    expect(layout).toContain('COLUMN_MIN_PX = 300');
    expect(layout).toContain('minSize={COLUMN_MIN_PX}');
    expect(layout).not.toContain('angkorgit-standard-cols-v1');
    expect(layout).toContain('angkorgit-preview-cols-v2');
    expect(layout).toContain('angkorgit-preview-history-right-v1');
    expect(layout).toContain('defaultSize={FILE_LIST_PX}');
    expect(layout).toContain('defaultSize={INSPECTOR_PX}');
    expect(layout).not.toContain('defaultSize="32%"');
    expect(layout).not.toContain('defaultSize="68%"');
    expect(layout).not.toContain('data-workspace-layout');
    expect(layout).toContain('data-preview-surface={previewSurface}');
  });

  it('vertical composites keep arrows local and never close adjacent surfaces', () => {
    const fs = require('fs');
    const path = require('path');
    const graph = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const working = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    const details = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    expect(graph).not.toContain('requestIslandNavigation');
    expect(working).not.toContain('requestIslandNavigation');
    expect(details).not.toContain('requestIslandNavigation');
    expect(working).not.toContain('focusGraph');
    expect(details).not.toContain('focusGraph');
    expect(working).not.toContain('closeCenterDiff');
    expect(details).toContain('if (diffs.length === 0)');
    expect(details).toContain('useUi.getState().closeCenterDiff()');
  });
});

describe('Accessibility - FilePathLabel truncated paths (#80)', () => {
  it('keeps full path for AT and never uses native title on the label', () => {
    const fs = require('fs');
    const path = require('path');
    const label = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/FilePathLabel.tsx'),
      'utf8',
    );
    expect(label).toContain('sr-only');
    expect(label).toContain('aria-hidden');
    expect(label).toContain('forwardRef');
    expect(label).not.toContain('title={path}');

    const row = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/FileListRow.tsx'),
      'utf8',
    );
    expect(row).toContain('aria-label={path}');

    const diff = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    expect(diff).toContain('<FileViewIdentity');
    const identity = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/file-view/FileViewIdentity.tsx'),
      'utf8',
    );
    expect(identity).toMatch(/<PathTip\s+path=\{path\}\s+side="left"/);
    expect(identity).toContain(
      'triggerClassName="min-w-[min(100%,var(--file-view-path-min))] flex-1"',
    );
  });
});

describe('Accessibility - Diff panel file identity row', () => {
  it('keeps path, status, size, and Stage on the identity row; Close stays on the tools row', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    const viewToggle = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffViewToggle.tsx'),
      'utf8',
    );
    const optionsToolbar = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffOptionsToolbar.tsx'),
      'utf8',
    );
    expect(src).toMatch(
      /<FileViewIdentity[\s\S]*path=\{target\.path\}[\s\S]*DiffFileSize[\s\S]*<DiffStat[\s\S]*<Checkbox/,
    );
    // One toolbar order, left to right. Reading options ride the shared strip first,
    // then this view's tools; file/change navigation pins to the right. Diff has no
    // close — a file stays selected while the list has one.
    expectOrder(
      src,
      '<DiffOptionsToolbar',
      'aria-label="File history"',
      'aria-label="Blame"',
      'noun="Change"',
      'noun="File"',
      '<FileViewIdentity',
      '<DiffFileSize',
      '<Checkbox',
      '<OpenInEditorButton',
      'filePath={target.path}',
    );
    // The shared strip keeps the same left-to-right options every diff view gets.
    const strip = optionsToolbar.slice(
      optionsToolbar.indexOf('export function DiffOptionsToolbar'),
    );
    expectOrder(strip, '<DiffViewToggle', '<DiffViewOptions');
    const options = optionsToolbar.slice(
      optionsToolbar.indexOf('export function DiffViewOptions'),
      optionsToolbar.indexOf('export function DiffOptionsToolbar'),
    );
    expectOrder(
      options.slice(options.indexOf('return (')),
      'aria-label="View options"',
      'Word diff',
      'Ignore whitespace',
      'Wrap long lines',
      'Show whole file',
    );
    expect(src).not.toContain('DiffSideBadge');
    expect(src).not.toContain('label="staged"');
    expect(src).not.toContain('label="modified"');
    expect(viewToggle).toContain('pressed={split}');
    expect(viewToggle).toContain("'Show inline diff'");
    expect(viewToggle).toContain("'Show side-by-side diff'");
    expect(src).not.toContain('label="Close diff"');
    expect(src).toContain('f.path !== target.path && (f.staged || f.unstaged)');
  });

  it('Blame and File history pin Back to diff on the tools row', () => {
    const fs = require('fs');
    const path = require('path');
    const blame = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/blame/BlamePanel.tsx'),
      'utf8',
    );
    const history = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/history/FileHistoryPanel.tsx'),
      'utf8',
    );
    expect(blame.split('<PaneHeader').length - 1).toBe(2);
    expect(history.split('<PaneHeader').length - 1).toBe(2);
    expectOrder(blame, 'aria-label="File history"', '<BackToDiffButton', '<FileViewIdentity');
    expectOrder(history, '<DiffOptionsToolbar', '<BackToDiffButton', '<FileViewIdentity');
    const chrome = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffViewChrome.tsx'),
      'utf8',
    );
    expect(chrome).toContain('aria-label="Back to diff"');
    expect(blame).toContain('className="ml-auto flex items-center"');
    expect(history).toContain('className="ml-auto flex items-center gap-2 flex-wrap"');
  });

  it('working copy diff is one scroll; a hunk check is the staged mark', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    const paint = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/diffPaint.ts'),
      'utf8',
    );
    const chrome = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/diffChrome.tsx'),
      'utf8',
    );
    expect(paint).not.toContain('onlySide');
    expect(src).not.toContain('onlySide');
    expect(chrome).toContain("aria-label={staged ? 'Unstage hunk' : 'Stage hunk'}");
  });

  it('Stage hunk hover highlights the matching hunk', () => {
    const fs = require('fs');
    const path = require('path');
    const viewer = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffViewer.tsx'),
      'utf8',
    );
    const chrome = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/diffChrome.tsx'),
      'utf8',
    );
    expect(chrome).toContain("aria-label={staged ? 'Unstage hunk' : 'Stage hunk'}");
    expect(chrome).toContain('onHoverHunk?.(hunkIndex)');
    expect(viewer).toContain('onHoverHunk: setHoverHunk');
    expect(viewer).toContain('hoverHunk');
  });

  it('large diffs paint without a Show Diff prompt', () => {
    const fs = require('fs');
    const path = require('path');
    const viewer = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffViewer.tsx'),
      'utf8',
    );
    expect(viewer).not.toContain('isGatedLargeTextDiff');
    expect(viewer).not.toContain('Show Diff');
    expect(viewer).toContain('VirtualInlineDiff');
  });

  it('Previous/next change stops at the ends, flashes change lines, and drives minimap activeIndex', () => {
    const fs = require('fs');
    const path = require('path');
    const panel = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
      'utf8',
    );
    const viewer = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/DiffViewer.tsx'),
      'utf8',
    );
    expect(panel).toContain('noun="Change"');
    expect(panel).toContain('index={changeIndex}');
    const stepper = fs.readFileSync(
      path.join(__dirname, '../../packages/design-system/src/components/Stepper.tsx'),
      'utf8',
    );
    expect(stepper).toContain('disabled={atStart}');
    expect(stepper).toContain('disabled={atEnd}');
    expect(panel).toContain('activeIndex={changeIndex}');
    expect(panel).toContain('setFlashChangeIndex(next)');
    expect(panel).toContain('setTimeout(() => setFlashChangeIndex(null), 450)');
    expect(panel).not.toContain('setHighlightHunk(blocks[next].hunkIndex)');
    expect(panel).toContain('changeIndex < 0 ? (direction === 1 ? 0 : -1)');
    expect(viewer).toContain('changeRegionLines');
    expect(viewer).toContain('flashLines');
    expect(viewer).toContain('setHoverHunk');
  });
});

describe('Accessibility - Diff hunk expand bars', () => {
  it('expand control is a labeled button', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/diff/diffChrome.tsx'),
      'utf8',
    );
    expect(src).toContain('type="button"');
    expect(src).toContain('Expand Up');
    expect(src).toContain('Expand Down');
    expect(src).toContain('Expand All');
    expect(src).toContain('ChevronDown');
    expect(src).toContain('ChevronUp');
    expect(src).toContain('ChevronsUpDown');
    expect(src).toContain('unmodified');
    expect(src).toContain('aria-label={labeled ? label : undefined}');
  });
});

describe('Accessibility - Commit inspector footer and AI status', () => {
  it('opens the first file when a commit is selected', () => {
    const fs = require('fs');
    const path = require('path');
    const inspector = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/Inspector.tsx'),
      'utf8',
    );
    const graph = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    expect(inspector).toContain('if (oid !== null) return;');
    expect(inspector).toContain('useUi.getState().closeCenterDiff()');
    expect(inspector).not.toContain('followFileSubject(fileView, selectedOid)');
    expect(inspector).toContain('const subject = useGraph((s) => s.inspectorSubject)');
    expect(graph).toContain(
      'if (ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile) return false;',
    );
    expect(graph).not.toContain(
      'if (ui.fileView || ui.centerEditor || ui.paletteOpen || ui.dialog || ui.conflictFile) return;',
    );
    expect(graph).not.toContain('data-focus-ring');
    expect(graph).not.toContain('peer-focus-visible');
    expect(graph).not.toContain("combo: 'arrowdown'");
    expect(graph).not.toContain("combo: 'arrowup'");
    expect(graph).toContain('onKeyDown={onGraphKeyDown}');
    expect(graph).not.toContain('data-island-mode');
    expect(graph).toContain('listFocusRef.current?.focus({ preventScroll: true })');
    expect(graph).toContain('g.select(next.oid, fileViewFollowMode(further != null))');
    expect(graph).toContain("useGraph.getState().setSelection(selectedOid, selectedOids, 'now')");
  });

  it('Reorder mode toggle and grip-only drag handles are named', () => {
    const fs = require('fs');
    const path = require('path');
    const graph = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const row = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    expect(graph).toContain(
      "aria-label={reorderMode ? 'Exit reorder mode' : 'Enter reorder mode'}",
    );
    expect(graph).toContain('pressed={reorderMode}');
    expect(graph).toContain('ToggleButton');
    expect(graph).not.toContain('bg-primary/15 text-primary hover:bg-primary/20');
    expect(graph).toContain('Hand');
    expect(graph).toContain('toggleReorderMode');
    expect(graph).toContain('filterSelectionToChain');
    expect(graph).toContain('rangeSelectOnChain');
    expect(graph).toContain('reorderSelectionSnapshot');
    expect(row).toContain('reorderLocked');
    expect(row).toContain('cursor-default opacity-quiet');
    expect(row).toContain('aria-label={`Drag to reorder ${commit.shortOid.slice(0, 7)}`}');
    expect(row).toContain('onReorderPointerDown');
    expect(row).toContain('hover:bg-list-hover');
    expect(row).toContain('SeparatorHorizontal');
    expect(graph).toContain("addEventListener('contextmenu', onCancel, true)");
    expect(graph).toContain('if (ev.button !== 2) return');
  });

  it('lists files first and splits the message on a saved drag handle', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    expectOrder(src, 'aria-label="Commit files"', 'aria-label="Commit message"');
    expect(src).toContain('angkorgit-commit-details');
    expect(src).toContain('const wantFirstFile = useRef(true)');
    expect(src).toContain('if (!loading && listedDiffs.length > 0) openFileAt(0)');
    expect(src).toContain('firstFileOpenDecision');
    expect(src).toContain('openFileAt(0)');
    expect(src).not.toContain('if (active) closeCenterDiff()');
    expect(src).toContain('setCursor(null)');
    expect(src).toContain('openFileAt(');
    expect(src).toContain('fileViewFollowMode(further)');
    expect(src).toContain('useFileViewFollow');
    expect(src).toContain('aria-label="Resize commit message"');
    expect(src).toContain('overflow-y-auto');
    // The one merged bar is a pane-level PaneHeader; group headers stick at top-0.
    expect(src).toContain('<PaneHeader');
    expect(src).toContain('<FileStatusGroups');
    expect(src).toContain('headerClassName="top-0"');
    expect(src).not.toContain('data-focus-ring');
    expect(src).toContain('focus-visible:ring-focus-ring');
    expect(src).not.toContain('peer-focus-visible');
    expect(src).not.toContain('Show full message');
    expect(src).toContain(
      "aria-label={aiBusy ? 'Stop explaining' : 'Explain this commit with AI'}",
    );
    expect(src).toContain('AiResultDialog');
    expect(src).toContain('aria-label="Group files by change"');
    expect(src).toContain('size="sm"');
    // Group / Fold share one slot, gated on a loaded, non-empty list.
    expect(src).toContain('!loading && !error && diffs.length > 0');
    expect(src).toContain('aria-label="Commit message"');
    expect(src).toContain('data-select-scope');
    expect(src).toContain('<CommitBody text={commit.body}');
    expect(src).toContain('aria-readonly="true"');
  });

  it('StickyListHeader sticks pane titles with scroll padding', () => {
    const fs = require('fs');
    const path = require('path');
    const header = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/StickyListHeader.tsx'),
      'utf8',
    );
    expect(header).toContain("pane: 'sticky top-0 z-20");
    expect(header).toContain("group: 'sticky top-9 z-10");
    expect(header).toContain("stickyGlassClass = 'bg-chrome-glass-95 backdrop-blur-sticky'");
    expect(header).toContain("return hasGroups ? 'scroll-pt-16' : 'scroll-pt-9'");

    const working = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    expect(working).toContain('StickyListHeader');
    expect(working).toContain('headerClassName="top-0"');
    expect(working).not.toContain('stickyListScrollPt(grouped)');
    expect(working).toContain('Changes {countLabel(changedFiles.length, files.length)}');
    expect(working).not.toContain('Staged {countLabel');
  });

  it('Working Copy flat and tree lists use linked commit-selection checkboxes', () => {
    const fs = require('fs');
    const path = require('path');
    const working = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );

    expect(working).toContain('commitInclusionState([file])');
    expect(working).toContain('checked={inclusionState(file)}');
    expect(working).toContain('toggleStage(entry)');
    expect(working).toContain('files={changedFiles}');
    expect(working).toContain('<FileTree');
    expect(working).toContain('renderFolderLeading={renderFolderLeading}');
    expect(working).toContain('checked={checked}');
    expect(working).toContain('for (const file of selectableFiles)');
    expect(working).not.toContain('event.shiftKey');
    expect(working).toContain('<PathTipLabel path={file.path} kind="conflicted" />');
    expect(working).toContain('<span>Resolve</span>');
    expect(working).toContain('<PaneEmpty');
    expect(working).toContain('title="Loading changes"');
    expect(working).toContain('description="Reading the working tree…"');
    expect(working).toContain('title="Working tree clean"');
    expect(working).toContain("cleanNext.note ?? 'There are no changes to commit.'");
    expect(working).not.toContain('Amend…');
    expect(working).not.toContain('Empty commit…');
    expect(working).toContain("from './HeadCommitStrip'");
    expect(working).toContain('<MessageCirclePlus className="size-3" /> Empty');
    expect(working).toContain('setEmpty(v === true)');
    expect(working).toContain('{(amend || allowEmpty) && (');
    expect(working).toContain("event.key !== 'Escape'");
    expect(working).toContain('aria-label="Cancel"');
    expect(working).toContain('<Ban className="size-3.5" />');
    expect(working).not.toContain('Cancel (Esc)');

    const headStrip = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/commit/HeadCommitStrip.tsx'),
      'utf8',
    );
    expect(headStrip).toContain('aria-label="Undo commit"');

    const tools = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/InspectorFileListTools.tsx'),
      'utf8',
    );
    const commitPane = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/CommitPane.tsx'),
      'utf8',
    );
    const commitDetails = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    // One merged file bar: the list tools lead it, Back to working copy closes it.
    // CommitPane owns Back and still shows a minimal header while a commit loads.
    expectOrder(commitDetails, '<InspectorFileListTools />', '{back}');
    expect(commitPane).toContain('aria-label="Back to working copy"');
    // Loaded commits get no second PaneHeader — CommitDetails' bar is the only one.
    expect(commitPane).toContain('commit ? undefined');
    expect(commitDetails).toContain('{back}');
    expect(tools).toContain('onClick={() => setFileTree(!fileTree)}');
    expect(tools).not.toContain('<List className="size-3.5" />');
  });

  it('status bar shows Cursor-style ahead/behind next to the branch and Fetches on click', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/StatusBar.tsx'),
      'utf8',
    );
    expect(src).toContain('data-testid="status-bar-divergence"');
    expect(src).toContain('`${capCount(ahead)}↑ ${capCount(behind)}↓`');
    expect(src).toContain('!repo.isDetached && repo.headBranch');
    expect(src).toContain('Not published');
    expect(src).toContain('no upstream');
    expect(src).toContain('text-primary');
    expect(src).toContain('unpublished || !remotes.length || !!busy');
    expect(src).toContain("source: 'status-bar'");
    expect(src).toContain('fetchOperation');
    expect(src).toContain('${ahead} ahead, ${behind} behind. Fetch');
  });

  it('status bar last-fetched chip is a labeled button that opens Git settings', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/StatusBar.tsx'),
      'utf8',
    );
    expect(src).toContain('Fetched {timeAgo(lastFetchedAt)}');
    expect(src).toContain("openDialog('settings', 'git')");
    expect(src).toContain('aria-label={');
    expect(src).toContain('fetchPeriod');
    expect(src).toContain('formatDate(lastFetchedAt)');
    expectOrder(
      src,
      'data-testid="status-bar-branch"',
      'data-testid="status-bar-fetched"',
      'flex-1',
    );
  });

  it('status bar AI chip is a labeled button that opens Settings', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/StatusBar.tsx'),
      'utf8',
    );
    expect(src).toContain('AI connection not tested');
    expect(src).toContain("openDialog('settings', 'ai')");
    expect(src).toContain('type="button"');
    expect(src).toContain('aria-label="Settings"');
    expect(src.lastIndexOf('aria-label="Settings"')).toBeGreaterThan(src.lastIndexOf('UI zoom'));
    expect(src.lastIndexOf('aria-label="Settings"')).toBeGreaterThan(
      src.lastIndexOf('Check for updates'),
    );
    expect(src).toContain('__BUILD_STAMP__');
  });

  it('status bar stays on one line and hides low-priority items as width shrinks', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/StatusBar.tsx'),
      'utf8',
    );
    expect(src).toContain('overflow-hidden whitespace-nowrap px-3');
    expect(src).toContain('max-[1100px]:hidden');
    expect(src).toContain('max-[950px]:hidden');
    expect(src).toContain('max-[850px]:hidden');
    expect(src).toContain('max-[720px]:hidden');
  });
});

describe('Accessibility - List items need proper structure', () => {
  it('FileHistoryPanel commit rows should have semantic structure', () => {
    const fs = require('fs');
    const path = require('path');
    const historyPath = path.join(
      __dirname,
      '../../apps/desktop/src/features/history/FileHistoryPanel.tsx',
    );
    const content = fs.readFileSync(historyPath, 'utf8');

    // Verify commit list has proper structure for E2E testing
    // Either role="row" or data-testid for commit items
    const hasRoleRow = content.includes('role="row"');
    const hasTestId =
      content.includes('data-testid="commit-row"') ||
      content.includes('data-testid="file-history-row"');

    if (!hasRoleRow && !hasTestId) {
      throw new Error(
        'FileHistoryPanel commit rows need either role="row" or data-testid for E2E tests. ' +
          'This would cause E2E test "opens file history from blame panel" to fail.',
      );
    }
    expect(content).toContain('wrapUnavailable');
    expect(content).toContain('<DiffViewer');
  });
});

describe('Accessibility - SplitButton', () => {
  it('labels the primary action and the menu trigger', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '../../packages/design-system/src/components/SplitButton.tsx'),
      'utf8',
    );
    expect(source).toContain('aria-label={ariaLabel}');
    expect(source).toContain('menuLabel ??');
    expect(source).toContain('rounded-r-none');
    expect(source).toContain('rounded-l-none');
    expect(source).toContain('group/split');
    expect(source).toContain('group-hover/split:[&:not(:hover)]:bg-button-ghost-peer');
  });
});

describe('Accessibility - Pane empty states', () => {
  it('Diff, Blame, History, graph, and range compare use PaneEmpty', () => {
    const fs = require('fs');
    const path = require('path');
    const read = (rel: string) =>
      fs.readFileSync(path.join(__dirname, '../../apps/desktop/src', rel), 'utf8');
    const files = [
      'features/ui/WorkspaceLayout.tsx',
      'features/diff/DiffPanel.tsx',
      'features/diff/DiffViewer.tsx',
      'features/blame/BlamePanel.tsx',
      'features/history/FileHistoryPanel.tsx',
      'features/graph/CommitGraph.tsx',
      'features/diff/RangeDiffPanel.tsx',
      'features/inspector/Inspector.tsx',
    ];
    for (const file of files) {
      expect(read(file)).toContain('<PaneEmpty');
    }
    const panel = read('features/diff/DiffPanel.tsx');
    expect(panel).toContain("'No diff to show'");
    expect(panel).toContain('The change may already be staged or resolved.');
    expect(panel).toContain("'Only whitespace changes found'");
    expect(panel).toContain('isWorkingCopy && statusFile?.staged');
    expect(panel).toContain(
      'These whitespace changes are staged and will be committed. Turn off Ignore whitespace to unstage them.',
    );
    expect(panel).toContain('Line and hunk stage are off while whitespace is hidden.');
    const layout = read('features/ui/WorkspaceLayout.tsx');
    const workspace = read('features/ui/workspace.ts');
    expect(layout).toContain('dockEmptyCopy(surface, subjectKind)');
    expect(workspace).toContain("title: 'No files'");
    expect(workspace).toContain("title: 'No changes'");
    expect(workspace).toContain("title: 'No commit selected'");
    expect(workspace).toContain('The working copy is clean.');
    expect(workspace).toContain('This commit did not change any files.');
    expect(workspace).toContain('Pick a commit in the graph to see its files.');
    expect(layout).not.toContain('Select a file to preview');
  });
});

describe('Accessibility - Open in editor title-bar control', () => {
  it('split button has labels for the default editor and the chooser', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/OpenInEditorButton.tsx'),
      'utf8',
    );
    expect(source).toContain('`Open repository in ${label}`');
    expect(source).toContain('filePath ? `Open in ${label}`');
    expect(source).toContain('menuLabel="Choose editor"');
    expect(source).toContain('no-drag');
  });
});

describe('Accessibility - Open in terminal title-bar control', () => {
  it('split button has labels for the default terminal and the chooser', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/OpenInTerminalButton.tsx'),
      'utf8',
    );
    expect(source).toContain('aria-label={`Open repository in ${label}`}');
    expect(source).toContain('menuLabel="Choose terminal"');
    expect(source).toContain('no-drag');
  });

  it('sits to the left of Open in editor on the title bar', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(__dirname, '../../apps/desktop/src/components/TitleBarOverlay.tsx'),
      'utf8',
    );
    expect(source.indexOf('<OpenInTerminalButton />')).toBeGreaterThan(-1);
    expect(source.indexOf('<OpenInTerminalButton />')).toBeLessThan(
      source.indexOf('<OpenInEditorButton />'),
    );
  });
});

describe('Accessibility - destructive actions name the object', () => {
  const read = (rel: string) => {
    const fs = require('fs');
    const path = require('path');
    return fs.readFileSync(path.join(__dirname, '../../apps/desktop/src', rel), 'utf8');
  };

  it('tag, branch, and stash actions name the object, not bare Delete', () => {
    const tags = read('components/ManageTagsPanel.tsx');
    expect(tags).toContain('Delete tag…');
    expect(tags).toContain("confirmLabel: 'Delete tag'");
    expect(tags).not.toContain('Trash2');

    const stashes = read('components/ManageStashesPanel.tsx');
    expect(stashes).toContain('Drop stash');
    expect(stashes).toContain('<ArchiveX');
    expect(stashes).not.toContain('Trash2');

    const branches = read('components/deleteBranchesDialog.tsx');
    expect(branches).toContain('Delete branch');
    const force = read('features/repository/deleteBranches.ts');
    expect(force).toContain("confirmLabel: names.length === 1 ? 'Force delete'");
  });

  it('working copy confirm names the file action', () => {
    const working = read('features/commit/WorkingCopyPanel.tsx');
    expect(working).toContain("confirmLabel: 'Discard changes'");
    expect(working).toContain('Confirm discard changes');
    expect(working).toContain('trashLabel()');
    expect(working).toContain('Discard changes…');
    expect(working).toContain('Discard ${menuTargets.length} files…');
    expect(working).not.toContain('Delete file');
    // `<FileX` stays allowed: it marks the Ignore rows, not a delete affordance.
    expect(working).not.toContain('<Trash2');
  });
});
