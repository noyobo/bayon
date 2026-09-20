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
});
