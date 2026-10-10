import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DiffLine } from '@bayon/core';
import { DEMO_LONG_DIFF_LINE, demoFileDiff } from '../../apps/desktop/src/core/demo';
import {
  diffSelectKey,
  selectAllAction,
} from '../../apps/desktop/src/features/diff/interaction/diffCopy';
import {
  absoluteLineOffset,
  rangeOutsideWindow,
  selectedDiffText,
  selectionEdgePan,
  windowLocalOffset,
} from '../../apps/desktop/src/features/diff/interaction/diffSelection';
import { editCommandFromKey } from '../../apps/desktop/src/features/diff/interaction/selectAllKey';
import type { FlatRow } from '../../apps/desktop/src/features/diff/render/VirtualDiff';

const root = join(import.meta.dir, '../..');

function line(content: string, kind: DiffLine['kind'] = 'context'): DiffLine {
  return { kind, oldLineNo: 1, newLineNo: 1, content };
}

function rows(...contents: string[]): FlatRow[] {
  return contents.map((content, i) => ({
    kind: 'line' as const,
    hunkIndex: 0,
    lineIndex: i,
    line: line(content),
    pair: null,
  }));
}

describe('diff selection keep (#144)', () => {
  it('joins selected line text across rows', () => {
    const list = rows('alpha', 'bravo', 'charlie');
    const layer = { closest: () => ({ dataset: { diffPane: 'new' } }) } as unknown as HTMLElement;
    const text = selectedDiffText(list, {
      anchor: { layer, row: 0, offset: 1 },
      focus: { layer, row: 2, offset: 4 },
    });
    expect(text).toBe('lpha\nbravo\nchar');
  });

  it('wires stable selection into both virtual painters', () => {
    const src = readFileSync(
      join(root, 'apps/desktop/src/features/diff/render/VirtualDiff.tsx'),
      'utf8',
    );
    expect(src).toContain('useStableSelection(rows, scrollRef)');
    expect(src).toContain('useStableSelection(props.rows, props.scrollRef)');
    expect(src).toContain('data-diff-row={item.index}');
    expect(src).toContain('data-diff-sentinel');
  });

  it('clamps the focus to the scroller edge while dragging past it', () => {
    const src = readFileSync(
      join(root, 'apps/desktop/src/features/diff/interaction/diffSelection.ts'),
      'utf8',
    );
    expect(src).toContain('function pastEdge(');
    expect(src).toContain('function edgeEndpoint(');
    expect(src).toContain("addEventListener('mousemove', onMouseMove, true)");
    expect(src).toContain('pastEdge(root, pointer.current)');
  });

  it('pans a selection that runs past the right edge, and keeps the caret in line coordinates', () => {
    expect(selectionEdgePan(100, 120)).toBe(0);
    expect(selectionEdgePan(120, 120)).toBe(0);
    expect(selectionEdgePan(150, 120)).toBe(30);
    expect(selectionEdgePan(400, 120)).toBe(48);

    expect(absoluteLineOffset(5, 0)).toBe(5);
    expect(absoluteLineOffset(5, 40)).toBe(45);
    expect(windowLocalOffset(45, 40, 20)).toBe(5);
    expect(windowLocalOffset(10, 40, 20)).toBe(0);
    expect(windowLocalOffset(90, 40, 20)).toBe(20);
    expect(rangeOutsideWindow(10, 40, 40, 120)).toBe(true);
    expect(rangeOutsideWindow(10, 50, 40, 120)).toBe(false);
    expect(rangeOutsideWindow(0, 0, 0, 80)).toBe(false);
    expect(rangeOutsideWindow(90, 90, 0, 80)).toBe(true);

    const src = readFileSync(
      join(root, 'apps/desktop/src/features/diff/interaction/diffSelection.ts'),
      'utf8',
    );
    expect(src).toContain('if (repainting.current || applying.current) return');
    expect(src).toContain('if (hidden.current) return');
    expect(src).toContain('panControllers.get(pane)?.(dx)');
    expect(src).toContain('followEdge');
    const view = readFileSync(
      join(root, 'apps/desktop/src/features/diff/render/VirtualDiff.tsx'),
      'utf8',
    );
    const marks = view.split('data-char-end={wrap ? undefined : win.end}').length - 1;
    expect(marks).toBe(2);
  });

  it('demo graph diff keeps a line the pane cannot show at once', () => {
    expect(DEMO_LONG_DIFF_LINE.length).toBeGreaterThan(400);
    const line = demoFileDiff.hunks
      .flatMap((hunk) => hunk.lines)
      .find((row) => row.content === DEMO_LONG_DIFF_LINE);
    expect(line?.kind).toBe('addition');
  });

  it('does not edge-clamp across split blank gaps inside the scroller', () => {
    const src = readFileSync(
      join(root, 'apps/desktop/src/features/diff/interaction/diffSelection.ts'),
      'utf8',
    );
    expect(src).toContain('function rowElAtPointer(');
    expect(src).toContain("f.kind === 'outside' && dragging.current && ptr && pastEdge(root, ptr)");
    expect(src).toContain('if (!rowElAtPointer(previous.anchor.layer, ptr))');
    expect(src).toContain('inBlankGap');
    expect(src).toContain('!inBlankGap');
  });

  it('keeps the caret off split blank gaps — only data-diff-row is selectable', () => {
    const css = readFileSync(join(root, 'apps/desktop/src/app/globals.css'), 'utf8');
    expect(css).toMatch(/\[data-diff-layer\]\s*\{[^}]*user-select:\s*none/s);
    expect(css).toMatch(/\[data-diff-row\]\s*\{[^}]*user-select:\s*text/s);
    expect(css).toMatch(/\[data-select-scope\]\s*\{[^}]*user-select:\s*text/s);
    const textRule = css.slice(css.indexOf('input,'), css.indexOf('[data-diff-pane]'));
    expect(textRule).toContain('\npre,');
    expect(textRule).toContain('user-select: text');
    const layerRule = css.slice(css.indexOf('[data-diff-pane]'), css.indexOf('[data-diff-row]'));
    expect(layerRule).not.toContain('pre');
  });

  it('lets a file path be dragged without copying the screen-reader path', () => {
    const label = readFileSync(join(root, 'apps/desktop/src/components/FilePathLabel.tsx'), 'utf8');
    expect(label).toContain('sr-only select-none');
    expect(label).toContain('select-text');
  });

  it('lets plain commit metadata be dragged', () => {
    const details = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/CommitDetails.tsx'),
      'utf8',
    );
    const graph = readFileSync(join(root, 'apps/desktop/src/features/graph/GraphRow.tsx'), 'utf8');
    const strip = readFileSync(
      join(root, 'apps/desktop/src/features/commit/HeadCommitStrip.tsx'),
      'utf8',
    );
    const editor = readFileSync(
      join(root, 'apps/desktop/src/features/editor/EditorPanel.tsx'),
      'utf8',
    );

    expect(details).toContain('shrink-0 select-text truncate text-[11px] font-medium');
    expect(details).toContain('className="select-text text-[11px] text-faint"');
    expect(graph).toContain('max-w-[7rem] shrink-0 select-text truncate text-[11px] text-muted');
    expect(graph).toContain('className="shrink-0 select-text truncate text-[11px] text-muted"');
    expect(graph).toContain('className="select-text text-[11px] text-faint"');
    expect(strip).toContain('select-text truncate text-xs font-medium');
    expect(strip).toContain('select-text font-mono tabular-nums');
    expect(editor).toContain('select-text truncate font-mono text-xs');
    expect(editor).not.toContain('select-none truncate font-mono text-xs');
  });
});

describe('select all target', () => {
  it('leaves a focused field to the browser', () => {
    expect(selectAllAction('diff-new', 'field')).toBe('field');
    expect(selectAllAction('scope', 'field')).toBe('field');
  });

  it('uses the diff pane under the pointer when focus is still the message', () => {
    expect(selectAllAction('diff-new', 'scope')).toBe('diff-new');
    expect(selectAllAction('diff-old', 'scope')).toBe('diff-old');
  });

  it('selects the message when the pointer is on it', () => {
    expect(selectAllAction('scope', 'list')).toBe('scope');
    expect(selectAllAction('scope', 'other')).toBe('scope');
  });

  it('selects the message from focus when the pointer is not on text', () => {
    expect(selectAllAction('other', 'scope')).toBe('scope');
  });

  it('leaves file-list select-all alone when the pointer is not on text', () => {
    expect(selectAllAction('other', 'list')).toBe('list');
  });

  it('does not select the diff when nothing owns the shortcut', () => {
    expect(selectAllAction('other', 'other')).toBe('suppress');
  });

  it('keeps edit commands off the native webview selectors', () => {
    const menu = readFileSync(join(root, 'apps/desktop/src-tauri/src/menu.rs'), 'utf8');
    const app = readFileSync(join(root, 'apps/desktop/src/app/App.tsx'), 'utf8');
    for (const name of ['undo', 'redo', 'cut', 'copy', 'paste', 'select_all']) {
      expect(menu).not.toContain(`PredefinedMenuItem::${name}`);
    }
    expect(menu).toContain('edit_menu_item');
    expect(app).toContain('useEditCommands');
  });

  it('maps edit chords and leaves shifted letters alone', () => {
    const key = (
      overrides: Partial<{
        key: string;
        metaKey: boolean;
        ctrlKey: boolean;
        shiftKey: boolean;
        altKey: boolean;
      }>,
    ) =>
      editCommandFromKey({
        key: 'c',
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        ...overrides,
      });
    expect(key({ key: 'c' })).toBe('copy');
    expect(key({ key: 'a' })).toBe('selectAll');
    expect(key({ key: 'z' })).toBe('undo');
    expect(key({ key: 'z', shiftKey: true })).toBe('redo');
    expect(key({ key: 'y', metaKey: false, ctrlKey: true })).toBe('redo');
    expect(key({ key: 'a', shiftKey: true })).toBeNull();
    expect(key({ key: 'c', altKey: true })).toBeNull();
  });

  it('keeps the select-all key when a whole-file diff is reallocated', () => {
    const hunk = {
      header: '@@ -1,2 +1,2 @@',
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 2,
      lines: [
        { kind: 'context' as const, oldLineNo: 1, newLineNo: 1, content: 'a' },
        { kind: 'context' as const, oldLineNo: 2, newLineNo: 2, content: 'b' },
      ],
    };
    const base = {
      path: 'src/a.ts',
      oldPath: null,
      status: 'modified' as const,
      isBinary: false,
      isImage: false,
      oldImage: null,
      newImage: null,
      additions: 0,
      deletions: 0,
      oldBytes: null,
      newBytes: null,
    };
    const once = { ...base, hunks: [{ ...hunk, lines: [...hunk.lines] }] };
    const twice = { ...base, hunks: [{ ...hunk, lines: [...hunk.lines] }] };
    expect(diffSelectKey(once)).toBe(diffSelectKey(twice));
    const wider = {
      ...hunk,
      lines: [
        ...hunk.lines,
        { kind: 'context' as const, oldLineNo: 3, newLineNo: 3, content: 'c' },
      ],
    };
    expect(diffSelectKey({ ...once, hunks: [wider] })).not.toBe(diffSelectKey(once));
  });
});
