import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DiffLine } from '@bayon/core';
import { selectedDiffText } from '../../apps/desktop/src/features/diff/diffSelection';
import type { FlatRow } from '../../apps/desktop/src/features/diff/VirtualDiff';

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
    const src = readFileSync(join(root, 'apps/desktop/src/features/diff/VirtualDiff.tsx'), 'utf8');
    expect(src).toContain('useStableSelection(rows, scrollRef)');
    expect(src).toContain('useStableSelection(props.rows, props.scrollRef)');
    expect(src).toContain('data-diff-row={item.index}');
    expect(src).toContain('data-diff-sentinel');
  });

  it('clamps the focus to the scroller edge while dragging past it', () => {
    const src = readFileSync(join(root, 'apps/desktop/src/features/diff/diffSelection.ts'), 'utf8');
    expect(src).toContain('function pastEdge(');
    expect(src).toContain('function edgeEndpoint(');
    expect(src).toContain("addEventListener('mousemove', onMouseMove, true)");
    expect(src).toContain('pastEdge(root, pointer.current)');
  });

  it('does not edge-clamp across split blank gaps inside the scroller', () => {
    const src = readFileSync(join(root, 'apps/desktop/src/features/diff/diffSelection.ts'), 'utf8');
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
  });
});
