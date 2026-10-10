import { describe, expect, it } from 'bun:test';
import { pairHunkLines, wordDiff } from '@bayon/core';
import { demoFileDiff } from '@/core/demo';
import { highlightedLineHtml } from '../../apps/desktop/src/features/diff/render/diffShared';

describe('wordDiff', () => {
  it('pairs the demo subword, Chinese and long-line edits across the insertion', () => {
    const hunk = demoFileDiff.hunks.find((item) => item.oldStart === 11000)!;
    const pairs = pairHunkLines(hunk);
    expect(
      pairs.filter((pair) => pair.left?.kind === 'deletion' && pair.right?.kind === 'addition'),
    ).toHaveLength(3);
    expect(
      pairs.some((pair) => pair.left === null && pair.right?.content.includes('an inserted line')),
    ).toBe(true);
    expect(hunk.lines.some((line) => line.content.length > 5000)).toBe(true);
  });
  it('marks identical lines as fully equal', () => {
    const { old: o, new: n } = wordDiff('const a = 1;', 'const a = 1;');
    expect(o).toEqual([{ text: 'const a = 1;', kind: 'equal' }]);
    expect(n).toEqual([{ text: 'const a = 1;', kind: 'equal' }]);
  });

  it('highlights only the changed word', () => {
    const { old: o, new: n } = wordDiff('const count = 1;', 'const total = 1;');
    expect(o.filter((s) => s.kind === 'removed').map((s) => s.text)).toEqual(['count']);
    expect(n.filter((s) => s.kind === 'added').map((s) => s.text)).toEqual(['total']);
  });

  it('handles insertion at the end', () => {
    const { new: n } = wordDiff('return value', 'return value ?? fallback');
    const added = n
      .filter((s) => s.kind === 'added')
      .map((s) => s.text)
      .join('');
    expect(added).toContain('fallback');
  });

  it('round-trips: concatenated segments equal the inputs', () => {
    const a = 'function render(items) { return items.map(f); }';
    const b = 'function render(rows) { return rows.flatMap(f); }';
    const { old: o, new: n } = wordDiff(a, b);
    expect(o.map((s) => s.text).join('')).toBe(a);
    expect(n.map((s) => s.text).join('')).toBe(b);
  });

  it('leaves a shared sliver unmarked', () => {
    const old = 'const renderRow = (row: Row) => <GraphRow key={row.oid} row={row} />;';
    const next = '/**';
    const { old: o, new: n } = wordDiff(old, next);
    expect(o.every((seg) => seg.kind === 'equal')).toBe(true);
    expect(n.every((seg) => seg.kind === 'equal')).toBe(true);
    expect(o.map((seg) => seg.text).join('')).toBe(old);
    expect(n.map((seg) => seg.text).join('')).toBe(next);
  });

  it('still marks an insertion on a line that otherwise matches', () => {
    const { new: n } = wordDiff('alpha', 'alpha beta gamma delta epsilon');
    expect(
      n
        .filter((seg) => seg.kind === 'added')
        .map((seg) => seg.text)
        .join(''),
    ).toContain('beta');
  });

  it('retains only line paint beyond the LCS cell cap', () => {
    const a = Array.from({ length: 1200 }, (_, i) => `col${i}`).join(', ');
    const b = Array.from({ length: 1200 }, (_, i) => `col${i + 1}`).join(', ');
    const start = performance.now();
    const { old: o, new: n } = wordDiff(a, b);
    expect(performance.now() - start).toBeLessThan(200);
    expect(o).toEqual([{ text: a, kind: 'equal' }]);
    expect(n).toEqual([{ text: b, kind: 'equal' }]);
  });

  it('refines camelCase subwords and keeps separated edits separated', () => {
    const result = wordDiff(
      'const getUserName = format(oldLabel);',
      'const getAccountName = format(newLabel);',
    );
    expect(
      result.old.filter((segment) => segment.kind === 'removed').map((segment) => segment.text),
    ).toEqual(['User', 'old']);
    expect(
      result.new.filter((segment) => segment.kind === 'added').map((segment) => segment.text),
    ).toEqual(['Account', 'new']);
  });

  it('preserves Chinese, combining marks, emoji and literal null characters', () => {
    const a = 'const label = "用户名称 café 😀\u0000";';
    const b = 'const label = "用户昵称 café 😃\u0000";';
    const result = wordDiff(a, b);
    expect(result.old.map((segment) => segment.text).join('')).toBe(a);
    expect(result.new.map((segment) => segment.text).join('')).toBe(b);
    expect(
      result.new.some((segment) => segment.kind === 'added' && segment.text.includes('昵')),
    ).toBe(true);
  });

  it('ignores indentation and shared punctuation when judging unrelated replacements', () => {
    const result = wordDiff(
      '                return first(arg);',
      '                throw other(err);',
    );
    expect(result.old.every((segment) => segment.kind === 'equal')).toBe(true);
    expect(result.new.every((segment) => segment.kind === 'equal')).toBe(true);
  });

  it('refines a small edit on a long line after removing its shared tail', () => {
    const tail = ` = "${'unchanged '.repeat(2000)}";`;
    const result = wordDiff(`const userName${tail}`, `const accountName${tail}`);
    expect(
      result.new.filter((segment) => segment.kind === 'added').map((segment) => segment.text),
    ).toEqual(['account']);
    const html = highlightedLineHtml({
      text: `const accountName${tail}`,
      other: `const userName${tail}`,
      language: 'typescript',
      side: 'new',
      inComment: false,
      useWordDiff: true,
      paintRange: { start: 0, end: 30 },
    });
    expect(html).toContain('bg-diff-word-add');
  });

  it('allows template expression word marks while preserving syntax', () => {
    const html = highlightedLineHtml({
      text: '<span>{{ accountName }}</span>',
      other: '<span>{{ userName }}</span>',
      language: 'xml',
      side: 'new',
      inComment: false,
      useWordDiff: true,
    });
    expect(html).toContain('bg-diff-word-add');
    expect(html).toContain('account');
  });
});

describe('word diff follows the horizontal window', () => {
  const line = 'const height = rows.length * ROW_HEIGHT;';

  it('drops a short line once the window has scrolled past it', () => {
    const html = highlightedLineHtml({
      text: line,
      other: 'const height = rows.length * ROW_HEIGHT_OLD;',
      language: 'typescript',
      side: 'old',
      inComment: false,
      useWordDiff: true,
      paint: '',
      paintRange: { start: line.length + 8, end: line.length + 40 },
    });
    expect(html).not.toContain('ROW_HEIGHT');
  });

  it('paints the window, not the start of the line', () => {
    const html = highlightedLineHtml({
      text: line,
      other: 'const height = rows.length * ROW_HEIGHT_OLD;',
      language: 'typescript',
      side: 'old',
      inComment: false,
      useWordDiff: true,
      paint: 'ROW_HEIGHT',
      paintRange: { start: line.indexOf('ROW_HEIGHT'), end: line.length },
    });
    expect(html).toContain('ROW_HEIGHT');
    expect(html).not.toContain('const height');
  });
});
