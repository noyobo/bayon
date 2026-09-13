import { describe, expect, it } from 'bun:test';
import {
  applyLayout,
  sidebarSetOpen,
  sidebarToggle,
  type WorkspaceInput,
  workspaceView,
} from '../../apps/desktop/src/features/ui/workspace';

const base: WorkspaceInput = {
  layout: 'standard',
  sidebarOpen: true,
  previewSidebarOpen: false,
  conflictFile: null,
  centerDiff: null,
  centerEditor: null,
  centerFileHistory: null,
  centerBlame: null,
};

describe('workspace view', () => {
  it('keeps the standard three panes when nothing is open', () => {
    expect(workspaceView(base)).toMatchObject({
      showSidebar: true,
      showPreviewSidebar: false,
      graphCovered: false,
      diffInCenter: false,
      showDiffDock: false,
    });
  });

  it('covers the graph with an immersive diff in standard layout', () => {
    expect(workspaceView({ ...base, centerDiff: { path: 'a.ts' } })).toMatchObject({
      showSidebar: false,
      graphCovered: true,
      diffInCenter: true,
      showDiffDock: false,
    });
  });

  it('docks the diff beside the graph in preview', () => {
    expect(
      workspaceView({ ...base, layout: 'preview', centerDiff: { path: 'a.ts' } }),
    ).toMatchObject({
      showSidebar: false,
      showPreviewSidebar: false,
      graphCovered: false,
      diffInCenter: false,
      showDiffDock: true,
    });
  });

  it('still shows the empty diff dock in preview with no file', () => {
    expect(workspaceView({ ...base, layout: 'preview' })).toMatchObject({
      showSidebar: false,
      graphCovered: false,
      showDiffDock: true,
    });
  });

  it('ignores sidebarOpen in preview', () => {
    expect(workspaceView({ ...base, layout: 'preview', sidebarOpen: true }).showSidebar).toBe(
      false,
    );
  });

  it('covers the graph for the editor and file history in both layouts', () => {
    expect(workspaceView({ ...base, centerEditor: 'a.ts' }).graphCovered).toBe(true);
    expect(workspaceView({ ...base, layout: 'preview', centerEditor: 'a.ts' })).toMatchObject({
      graphCovered: true,
      showDiffDock: false,
    });
    expect(workspaceView({ ...base, centerFileHistory: 'a.ts' })).toMatchObject({
      showSidebar: false,
      graphCovered: true,
      focusMode: true,
    });
  });

  it('shows the preview sidebar over file history without docking a column', () => {
    expect(
      workspaceView({
        ...base,
        layout: 'preview',
        previewSidebarOpen: true,
        centerFileHistory: 'a.ts',
      }),
    ).toMatchObject({
      showSidebar: false,
      showPreviewSidebar: true,
      graphCovered: true,
    });
  });

  it('hides the preview sidebar while the conflict resolver is open', () => {
    expect(
      workspaceView({
        ...base,
        layout: 'preview',
        previewSidebarOpen: true,
        conflictFile: 'a.ts',
      }).showPreviewSidebar,
    ).toBe(false);
  });
});

describe('sidebar toggle', () => {
  it('slides the preview sidebar without leaving preview or clearing the diff', () => {
    expect(
      sidebarToggle({
        layout: 'preview',
        sidebarOpen: false,
        previewSidebarOpen: false,
        conflictFile: null,
        centerDiff: { path: 'a.ts' },
      }),
    ).toEqual({
      previewSidebarOpen: true,
    });
  });

  it('does nothing in preview while the conflict resolver is open', () => {
    expect(
      sidebarToggle({
        layout: 'preview',
        sidebarOpen: true,
        previewSidebarOpen: false,
        conflictFile: 'a.ts',
        centerDiff: null,
      }),
    ).toEqual({});
  });

  it('closes an immersive diff and shows the sidebar', () => {
    expect(
      sidebarToggle({
        layout: 'standard',
        sidebarOpen: true,
        previewSidebarOpen: false,
        conflictFile: null,
        centerDiff: { path: 'a.ts' },
      }),
    ).toEqual({
      centerDiff: null,
      sidebarOpen: true,
    });
  });

  it('otherwise flips the persisted sidebar preference', () => {
    expect(
      sidebarToggle({
        layout: 'standard',
        sidebarOpen: true,
        previewSidebarOpen: false,
        conflictFile: null,
        centerDiff: null,
      }),
    ).toEqual({
      sidebarOpen: false,
    });
  });
});

describe('layout and sidebar open', () => {
  it('clears the preview sidebar when switching layout', () => {
    expect(applyLayout('preview')).toEqual({ layout: 'preview', previewSidebarOpen: false });
    expect(applyLayout('standard')).toEqual({ layout: 'standard', previewSidebarOpen: false });
  });

  it('opens the preview sidebar without writing the standard preference', () => {
    expect(sidebarSetOpen({ layout: 'preview', conflictFile: null }, true)).toEqual({
      previewSidebarOpen: true,
    });
    expect(sidebarSetOpen({ layout: 'standard', conflictFile: null }, false)).toEqual({
      sidebarOpen: false,
    });
  });
});
