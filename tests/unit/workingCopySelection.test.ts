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
import { workingCopySides } from '../../apps/desktop/src/features/commit/workingCopySides';

const a = { path: 'a.ts', staged: false };
const b = { path: 'b.ts', staged: false };
const c = { path: 'c.ts', staged: false };
const hidden = { path: 'folded/d.ts', staged: false };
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
    expect(menuSides([a, b], c)).toEqual({ replace: true, sides: [c] });
    expect(menuSides([a], a)).toEqual({ replace: true, sides: [a] });
  });

  it('both sides of one path discard back to HEAD once', () => {
    expect(
      discardRequests([
        { path: 'src/core/ipc.ts', staged: true },
        { path: 'src/core/ipc.ts', staged: false },
        b,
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

  it('demo changes list can show a range, both sides, and a tree', () => {
    const sides = workingCopySides(demoStatus.files);
    const paths = new Set(sides.map((side) => side.file.path));
    expect(paths.size).toBeGreaterThanOrEqual(3);
    expect(sides.some((side) => side.file.path.includes('/'))).toBe(true);
    const both = demoStatus.files.find((file) => file.staged && file.unstaged);
    expect(both?.path).toBe('src/core/ipc.ts');
  });

  it('the list reads modifiers and discard is one trash call', () => {
    const panel = readFileSync('apps/desktop/src/features/commit/WorkingCopyPanel.tsx', 'utf8');
    expect(panel).toContain('sideClickMods');
    expect(panel).toContain('onClick={(_file, event) => onSideClick(file, side.staged, event)}');
    expect(panel).toContain('discardFiles');
    expect(panel).not.toContain('discardStagedFile');
    const stage = readFileSync('apps/desktop/src-tauri/src/core/stage.rs', 'utf8');
    expect(stage).toContain('trash::delete_all');
  });
});
