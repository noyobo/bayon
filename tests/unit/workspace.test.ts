import { describe, expect, it } from 'bun:test';
import {
  applyLayout,
  type FileView,
  fileViewOpen,
  followFileSubject,
  keepWholeFile,
  sidebarSetOpen,
  sidebarToggle,
  type WorkspaceInput,
  workspaceView,
} from '../../apps/desktop/src/features/ui/workspace';

const diff = (path = 'a.ts'): FileView => ({ kind: 'diff', target: { path } });
const blame = (path = 'a.ts'): FileView => ({ kind: 'blame', target: { path } });
const history = (path = 'a.ts'): FileView => ({ kind: 'history', target: { path } });

const base: WorkspaceInput = {
  layout: 'standard',
  sidebarOpen: true,
  previewSidebarOpen: false,
  conflictFile: null,
  fileView: null,
  centerEditor: null,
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
    expect(workspaceView({ ...base, fileView: diff() })).toMatchObject({
      showSidebar: false,
      graphCovered: true,
      diffInCenter: true,
      showDiffDock: false,
    });
  });

  it('keeps the sidebar hidden when leaving preview with a file still open', () => {
    expect(workspaceView({ ...base, layout: 'preview', fileView: diff() }).showSidebar).toBe(false);
    expect(workspaceView({ ...base, fileView: diff() }).showSidebar).toBe(false);
  });

  it('docks the diff beside the graph in preview', () => {
    expect(workspaceView({ ...base, layout: 'preview', fileView: diff() })).toMatchObject({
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
    expect(workspaceView({ ...base, layout: 'preview', fileView: history() })).toMatchObject({
      graphCovered: false,
      showDiffDock: true,
      focusMode: false,
    });
    expect(workspaceView({ ...base, fileView: history() })).toMatchObject({
      graphCovered: true,
      diffInCenter: true,
      focusMode: false,
      showSidebar: false,
    });
  });

  it('docks blame like a diff and keeps the inspector', () => {
    expect(workspaceView({ ...base, layout: 'preview', fileView: blame() })).toMatchObject({
      graphCovered: false,
      showDiffDock: true,
      focusMode: false,
    });
    expect(workspaceView({ ...base, fileView: blame() })).toMatchObject({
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
        fileView: history(),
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
  it('opens the preview refs pane without leaving preview or clearing the diff', () => {
    expect(
      sidebarToggle({
        layout: 'preview',
        sidebarOpen: false,
        previewSidebarOpen: false,
        conflictFile: null,
        fileView: diff(),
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
        fileView: null,
      }),
    ).toEqual({});
  });

  it('closes an immersive file view and shows the sidebar', () => {
    expect(
      sidebarToggle({
        layout: 'standard',
        sidebarOpen: true,
        previewSidebarOpen: false,
        conflictFile: null,
        fileView: diff(),
      }),
    ).toEqual({
      fileView: null,
      selectedFile: null,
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
        fileView: null,
      }),
    ).toEqual({
      sidebarOpen: false,
    });
  });
});

describe('followFileSubject', () => {
  it('keeps the path when blame is on and the subject changes', () => {
    expect(
      followFileSubject({ kind: 'blame', target: { path: 'a.ts', oid: 'abc' } }, 'def'),
    ).toEqual({
      action: 'update',
      path: 'a.ts',
      oid: 'def',
    });
    expect(
      followFileSubject({ kind: 'history', target: { path: 'a.ts', oid: 'abc' } }, null),
    ).toEqual({
      action: 'update',
      path: 'a.ts',
    });
    expect(followFileSubject({ kind: 'blame', target: { path: 'a.ts' } }, null)).toEqual({
      action: 'keep',
    });
  });

  it('closes a commit diff when the file view is a Diff', () => {
    expect(
      followFileSubject({ kind: 'diff', target: { path: 'a.ts', oid: 'abc' } }, 'def'),
    ).toEqual({
      action: 'close',
    });
    expect(followFileSubject({ kind: 'diff', target: { path: 'a.ts', oid: 'abc' } }, null)).toEqual(
      {
        action: 'close',
      },
    );
    expect(followFileSubject({ kind: 'diff', target: { path: 'a.ts' } }, null)).toEqual({
      action: 'keep',
    });
  });
});

describe('fileViewOpen', () => {
  it('keeps oid and staged when File history opens the same path', () => {
    expect(
      fileViewOpen(
        'history',
        'a.ts',
        { kind: 'diff', target: { path: 'a.ts', oid: 'abc', staged: true } },
        null,
      ),
    ).toEqual({
      fileView: { kind: 'history', target: { path: 'a.ts', oid: 'abc', staged: true } },
      selectedFile: { path: 'a.ts', staged: true },
    });
  });

  it('takes staged from the selected file when opening a new path', () => {
    expect(fileViewOpen('history', 'b.ts', diff(), { path: 'b.ts', staged: true })).toEqual({
      fileView: { kind: 'history', target: { path: 'b.ts', oid: undefined, staged: true } },
      selectedFile: { path: 'b.ts', staged: true },
    });
  });

  it('uses the given rev for Blame and leaves the selected file alone', () => {
    expect(
      fileViewOpen('blame', 'a.ts', diff(), { path: 'other.ts', staged: true }, 'abc'),
    ).toEqual({
      fileView: { kind: 'blame', target: { path: 'a.ts', oid: 'abc', staged: undefined } },
      selectedFile: { path: 'other.ts', staged: true },
    });
  });

  it('infers staged for working-copy Blame', () => {
    expect(
      fileViewOpen('blame', 'a.ts', { kind: 'diff', target: { path: 'a.ts', staged: true } }, null),
    ).toEqual({
      fileView: { kind: 'blame', target: { path: 'a.ts', oid: undefined, staged: true } },
      selectedFile: { path: 'a.ts', staged: true },
    });
  });
});

describe('keepWholeFile', () => {
  const a = { path: 'a.ts', oid: 'abc', staged: true };

  it('keeps Show whole file when path, oid, and staged stay', () => {
    expect(keepWholeFile(a, { ...a }, true)).toBe(true);
    expect(keepWholeFile(a, { ...a, oldPath: 'was.ts' }, true)).toBe(true);
  });

  it('turns it off when the Diff identity changes', () => {
    expect(keepWholeFile(a, { ...a, path: 'b.ts' }, true)).toBe(false);
    expect(keepWholeFile(a, { ...a, oid: 'def' }, true)).toBe(false);
    expect(keepWholeFile(a, { ...a, staged: false }, true)).toBe(false);
    expect(keepWholeFile(a, { path: 'a.ts' }, true)).toBe(false);
  });

  it('stays off when it was already off', () => {
    expect(keepWholeFile(a, { ...a }, false)).toBe(false);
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
