import { describe, expect, it } from 'bun:test';
import {
  applyLayout,
  followFileSubject,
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
  centerFileHistory: false,
  centerBlame: false,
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

  it('covers the graph for the editor in both layouts', () => {
    expect(workspaceView({ ...base, centerEditor: 'a.ts' }).graphCovered).toBe(true);
    expect(workspaceView({ ...base, layout: 'preview', centerEditor: 'a.ts' })).toMatchObject({
      graphCovered: true,
      showDiffDock: false,
    });
  });

  it('docks file history like a diff and keeps the inspector', () => {
    expect(
      workspaceView({
        ...base,
        layout: 'preview',
        centerDiff: { path: 'a.ts' },
        centerFileHistory: true,
      }),
    ).toMatchObject({
      graphCovered: false,
      showDiffDock: true,
      focusMode: false,
    });
    expect(
      workspaceView({ ...base, centerDiff: { path: 'a.ts' }, centerFileHistory: true }),
    ).toMatchObject({
      graphCovered: true,
      diffInCenter: true,
      focusMode: false,
      showSidebar: false,
    });
  });

  it('docks blame like a diff and keeps the inspector', () => {
    expect(
      workspaceView({
        ...base,
        layout: 'preview',
        centerDiff: { path: 'a.ts' },
        centerBlame: true,
      }),
    ).toMatchObject({
      graphCovered: false,
      showDiffDock: true,
      focusMode: false,
    });
    expect(
      workspaceView({ ...base, centerDiff: { path: 'a.ts' }, centerBlame: true }),
    ).toMatchObject({
      graphCovered: true,
      diffInCenter: true,
      focusMode: false,
      showSidebar: false,
    });
  });

  it('shows the preview sidebar over file history while the dock stays', () => {
    expect(
      workspaceView({
        ...base,
        layout: 'preview',
        previewSidebarOpen: true,
        centerDiff: { path: 'a.ts' },
        centerFileHistory: true,
      }),
    ).toMatchObject({
      showSidebar: false,
      showPreviewSidebar: true,
      graphCovered: false,
      showDiffDock: true,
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
      centerBlame: false,
      centerFileHistory: false,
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

describe('followFileSubject', () => {
  it('keeps the path when blame is on and the subject changes', () => {
    expect(followFileSubject(true, { path: 'a.ts', oid: 'abc' }, 'def')).toEqual({
      action: 'update',
      path: 'a.ts',
      oid: 'def',
    });
    expect(followFileSubject(true, { path: 'a.ts', oid: 'abc' }, null)).toEqual({
      action: 'update',
      path: 'a.ts',
    });
    expect(followFileSubject(true, { path: 'a.ts' }, null)).toEqual({ action: 'keep' });
  });

  it('closes a commit diff when blame is off', () => {
    expect(followFileSubject(false, { path: 'a.ts', oid: 'abc' }, 'def')).toEqual({
      action: 'close',
    });
    expect(followFileSubject(false, { path: 'a.ts', oid: 'abc' }, null)).toEqual({
      action: 'close',
    });
    expect(followFileSubject(false, { path: 'a.ts' }, null)).toEqual({ action: 'keep' });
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
