import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { demoStatus } from '../../apps/desktop/src/core/demo';
import {
  applySideClick,
  discardRequests,
  menuSides,
  rangeSides,
  selectAllSides,
  shiftSelectStep,
  sideClickMods,
} from '../../apps/desktop/src/features/commit/workingCopySelection';

const a = 'a.ts';
const b = 'b.ts';
const c = 'c.ts';
const hidden = 'folded/d.ts';
const visible = [a, b, c];

describe('working copy multi-select', () => {
  it('plain click replaces the set', () => {
    expect(applySideClick(a, [a, b], c, visible, { shift: false, toggle: false })).toEqual({
      primary: c,
      selected: [c],
    });
  });

  it('command-click toggles and moves the primary', () => {
    expect(applySideClick(a, [a], b, visible, { shift: false, toggle: true })).toEqual({
      primary: b,
      selected: [a, b],
    });
    expect(applySideClick(b, [a, b], a, visible, { shift: false, toggle: true })).toEqual({
      primary: b,
      selected: [b],
    });
    expect(applySideClick(a, [a], a, visible, { shift: false, toggle: true })).toEqual({
      primary: null,
      selected: [],
    });
  });

  it('shift-click ranges only along the visible rows and keeps the anchor', () => {
    // Folded tree rows, collapsed groups, and the filter are omitted from `visible`.
    expect(applySideClick(c, [c], a, visible, { shift: true, toggle: false })).toEqual({
      primary: c,
      selected: [a, b, c],
    });
    expect(rangeSides(a, c, [a, c])).toEqual([a, c]);
    expect(rangeSides(a, c, [a, c])).not.toContainEqual(hidden);
  });

  it('shift+arrow extends from the anchor and shrinks back', () => {
    const extended = shiftSelectStep(a, [a], 1, visible);
    expect(extended).toEqual({ selected: [a, b], edge: b });
    expect(shiftSelectStep(a, extended?.selected ?? [], 1, visible)).toEqual({
      selected: [a, b, c],
      edge: c,
    });
    expect(shiftSelectStep(a, [a, b, c], -1, visible)).toEqual({
      selected: [a, b],
      edge: b,
    });
  });

  it('shift+arrow drops a non-contiguous command-click set', () => {
    expect(shiftSelectStep(a, [a, c], 1, visible)).toEqual({
      selected: [a, b],
      edge: b,
    });
  });

  it('command-a selects the visible rows', () => {
    expect(selectAllSides(visible)).toEqual(visible);
  });

  it('right-click keeps a multi-selection only when the row is inside it', () => {
    expect(menuSides([a, b], b).replace).toBe(false);
    expect(menuSides([a, b], c)).toEqual({ replace: true, paths: [c] });
    expect(menuSides([a], a)).toEqual({ replace: true, paths: [a] });
  });

  it('a partial file discards back to HEAD once', () => {
    expect(
      discardRequests([
        { path: 'src/core/ipc.ts', staged: 'modified', unstaged: 'modified' },
        { path: 'b.ts', staged: null, unstaged: 'modified' },
      ]),
    ).toEqual([
      { file: 'src/core/ipc.ts', staged: true },
      { file: 'b.ts', staged: false },
    ]);
  });

  it('shift wins over command', () => {
    expect(sideClickMods({ shiftKey: true, metaKey: true, ctrlKey: false })).toEqual({
      shift: true,
      toggle: false,
    });
  });

  it('demo changes are one path each, including a partial file', () => {
    const paths = demoStatus.files.map((file) => file.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.length).toBeGreaterThanOrEqual(3);
    expect(paths.some((path) => path.includes('/'))).toBe(true);
    expect(demoStatus.files.find((file) => file.staged && file.unstaged)?.path).toBe(
      'src/features/graph/CommitGraph.tsx',
    );
  });

  it('the list reads modifiers and discard is one trash call', () => {
    const panel = readFileSync('apps/desktop/src/features/commit/WorkingCopyPanel.tsx', 'utf8');
    expect(panel).toContain('sideClickMods');
    expect(panel).toContain('onClick={(_file, event) => onSideClick(file, event)}');
    expect(panel).toContain('discardFiles');
    expect(panel).not.toContain('discardStagedFile');
    const stage = readFileSync('apps/desktop/src-tauri/src/core/stage.rs', 'utf8');
    expect(stage).toContain('trash::delete_all');
  });
});
