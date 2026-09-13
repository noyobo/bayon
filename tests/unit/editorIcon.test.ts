import { describe, expect, it } from 'bun:test';
import {
  editorMark,
  editorMarkIds,
  markNeedsPlate,
  markPaths,
} from '../../apps/desktop/src/shared/editorIcon';
import { isStaleEditor, showOpenInEditorControl } from '../../apps/desktop/src/shared/openInEditor';

describe('editorMark', () => {
  it('returns a baked Simple Icons path for Cursor', () => {
    const mark = editorMark('cursor');
    expect(mark?.slug).toBe('cursor');
    expect(mark?.hex).toBe('000000');
    expect(mark?.path.startsWith('M')).toBe(true);
  });

  it('uses the three-tone VS Code ribbon', () => {
    const mark = editorMark('vscode');
    expect(mark?.viewBox).toBe('0 0 1024 1024');
    expect(markPaths(mark!).map((p) => p.fill)).toEqual(['#0065A9', '#007ACC', '#1F9CF0']);
    expect(editorMark('vscode-insiders')?.layers).toBe(mark?.layers);
    expect(markNeedsPlate('007ACC')).toBe(false);
    expect(markNeedsPlate('000000')).toBe(true);
  });

  it('has no mark for Fleet or None', () => {
    expect(editorMark('fleet')).toBeNull();
    expect(editorMark('none')).toBeNull();
  });

  it('covers the editors Simple Icons still ships, plus VS Code', () => {
    expect(editorMarkIds()).toContain('zed');
    expect(editorMarkIds()).toContain('vscodium');
    expect(editorMarkIds()).toContain('vscode');
  });
});

describe('open-in-editor visibility', () => {
  const found = [
    { id: 'vscode', label: 'Visual Studio Code', path: '/bin/code', launch: 'binary' },
  ];

  it('hides the control when nothing is installed and Settings is None', () => {
    expect(showOpenInEditorControl([], 'none', false)).toBe(false);
  });

  it('shows a stale default when the saved editor is gone', () => {
    expect(showOpenInEditorControl([], 'cursor', false)).toBe(true);
    expect(isStaleEditor([], 'cursor')).toBe(true);
    expect(isStaleEditor(found, 'vscode')).toBe(false);
  });

  it('shows the control when editors are installed even if Settings is None', () => {
    expect(showOpenInEditorControl(found, 'none', false)).toBe(true);
  });
});
