import { describe, expect, it } from 'bun:test';
import {
  dockEmptyCopy,
  type FileView,
  fileViewOpen,
  followFileSubject,
  keepWholeFile,
  type WorkspaceInput,
  workingCopyPreviewTarget,
  workspaceView,
} from '../../apps/desktop/src/features/ui/workspace';

const diff = (path = 'a.ts'): FileView => ({ kind: 'diff', target: { path } });

const base: WorkspaceInput = {
  centerEditor: null,
};

describe('workspace view', () => {
  it('shows the empty diff dock beside the graph', () => {
    expect(workspaceView(base)).toEqual({
      graphCovered: false,
      showDiffDock: true,
    });
  });

  it('covers the graph for the editor and hides the dock', () => {
    expect(workspaceView({ centerEditor: 'a.ts' })).toEqual({
      graphCovered: true,
      showDiffDock: false,
    });
  });
});

describe('dockEmptyCopy', () => {
  it('uses the subject, not just the History surface', () => {
    expect(dockEmptyCopy('history', 'none')).toEqual({
      title: 'No commit selected',
      description: 'Pick a commit in the graph to see its files.',
    });
    expect(dockEmptyCopy('history', 'commit').title).toBe('No files');
    expect(dockEmptyCopy('changes', 'workingCopy').title).toBe('No changes');
  });
});

describe('workingCopyPreviewTarget', () => {
  const files = [
    { path: 'keep.ts', staged: 'M', unstaged: null },
    { path: 'other.ts', staged: null, unstaged: 'M' },
  ];

  it('keeps the path already on screen, otherwise the first change', () => {
    expect(workingCopyPreviewTarget(files, 'other.ts')).toEqual({
      path: 'other.ts',
      staged: false,
    });
    expect(workingCopyPreviewTarget(files, 'missing.ts')).toEqual({
      path: 'keep.ts',
      staged: true,
    });
  });

  it('clears the dock only when the working copy has no files', () => {
    expect(workingCopyPreviewTarget([], 'keep.ts')).toBeNull();
    expect(
      workingCopyPreviewTarget([{ path: 'clean.ts', staged: null, unstaged: null }], null),
    ).toBeNull();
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
