import { describe, expect, it } from 'bun:test';
import { pairHunkLines, wordDiff, wordDiffLines } from '@bayon/core';
import { demoFileDiff } from '@/core/demo';
import {
  diffHighlightLines,
  highlightedLineHtml,
  prepareCommentStates,
} from '../../apps/desktop/src/features/diff/render/diffShared';

describe('wordDiff', () => {
  it('locks the demo shape with insertions on both sides of a dollar-prefixed identifier', () => {
    const hunk = demoFileDiff.hunks.find((item) => item.oldStart === 14000)!;
    const pair = pairHunkLines(hunk)[0];
    expect(pair.left?.content).toBe("import { $logPathText } from './log-path';");
    expect(pair.right?.content).toBe(
      "import { $logPath, $logPathText, logFile } from './log-path';",
    );
    const result = wordDiff(pair.left!.content, pair.right!.content);
    expect(
      result.new.filter((segment) => segment.kind === 'added').map((segment) => segment.text),
    ).toEqual(['$logPath, ', ', logFile']);
  });

  for (const [name, retained, inserted] of [
    ['camelCase', 'logPathText', 'logPath'],
    ['snake_case', 'log_path_text', 'log_path'],
    ['acronym', 'HTTPServer', 'HTTP'],
    ['dollar prefix', '$logPathText', '$logPath'],
    ['Unicode', '用户名称', '用户'],
  ]) {
    it(`preserves the complete ${name} identifier between two insertions`, () => {
      const before = `import { ${retained} } from 'source';`;
      const after = `import { ${inserted}, ${retained}, extra } from 'source';`;
      const result = wordDiff(before, after);
      expect(result.old).toEqual([{ text: before, kind: 'equal' }]);
      expect(
        result.new.filter((segment) => segment.kind === 'added').map((segment) => segment.text),
      ).toEqual([`${inserted}, `, ', extra']);
      const reversed = wordDiff(after, before);
      expect(reversed.new).toEqual(result.old);
      expect(
        reversed.old.filter((segment) => segment.kind === 'removed').map((segment) => segment.text),
      ).toEqual([`${inserted}, `, ', extra']);
    });
  }

  it('marks the complete import inserted before an identifier with a shared prefix', () => {
    const before = "import { logPathText } from './log-path';";
    const after = "import { logPath, logPathText } from './log-path';";
    const hunk = demoFileDiff.hunks.find((item) => item.oldStart === 12000)!;
    const pair = pairHunkLines(hunk)[0];
    expect(pair.left?.content).toBe(before);
    expect(pair.right?.content).toBe(after);
    expect(wordDiff(before, after)).toEqual({
      old: [{ text: before, kind: 'equal' }],
      new: [
        { text: 'import { ', kind: 'equal' },
        { text: 'logPath, ', kind: 'added' },
        { text: "logPathText } from './log-path';", kind: 'equal' },
      ],
    });
    expect(wordDiff(after, before)).toEqual({
      old: [
        { text: 'import { ', kind: 'equal' },
        { text: 'logPath, ', kind: 'removed' },
        { text: "logPathText } from './log-path';", kind: 'equal' },
      ],
      new: [{ text: before, kind: 'equal' }],
    });
  });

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

  it('also bounds the subword refinement of one large identifier', () => {
    const before = `const value = "${'sharedOld_'.repeat(500)}";`;
    const after = `const value = "${'sharedNew_'.repeat(500)}";`;
    expect(wordDiff(before, after)).toEqual({
      old: [{ text: before, kind: 'equal' }],
      new: [{ text: after, kind: 'equal' }],
    });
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

describe('word diff across split and joined lines', () => {
  const hunk = demoFileDiff.hunks.find((item) => item.oldStart === 13000)!;
  const before = hunk.lines.filter((line) => line.kind === 'deletion').map((line) => line.content);
  const after = hunk.lines.filter((line) => line.kind === 'addition').map((line) => line.content);
  const changed = (segments: ReturnType<typeof wordDiff>['old']) =>
    segments
      .filter((segment) => segment.kind !== 'equal')
      .map((segment) => segment.text)
      .join('');

  it('keeps a dollar-prefixed import intact when splitting and adding neighboring names', () => {
    const result = wordDiffLines(
      ['import { $logPathText } from "paths";'],
      ['import {', '  $logPath,', '  $logPathText,', '  extra,', '} from "paths";'],
    );
    expect(changed(result.new[1]).trim()).toBe('$logPath,');
    expect(changed(result.new[2]).trim()).toBe(',');
    expect(changed(result.new[3]).trim()).toBe('extra,');
    expect(changed(result.old[0]).trim()).toBe('');
  });

  it('preserves one existing call and marks a duplicate call added during the split', () => {
    const result = wordDiffLines(
      ['run: () => run(value),'],
      ['run: () => {', '  run(value);', '  run(value);', '},'],
    );
    expect(changed(result.old[0])).toBe('');
    expect(result.new.slice(1, 3).map(changed).join('')).toContain('run(value)');
    const retainedCalls = result.new
      .flat()
      .filter((segment) => segment.kind === 'equal')
      .map((segment) => segment.text)
      .join('');
    expect(retainedCalls.match(/run\(value\)/g)).toHaveLength(1);
  });

  it('limits formatting-only changes to whitespace and the added trailing comma', () => {
    const result = wordDiffLines(
      ['const value = run(a, b);'],
      ['const value = run(', '  a,', '  b,', ');'],
    );
    expect(result.old.map(changed).join('').trim()).toBe('');
    expect(result.new.map(changed).join('').replace(/\s/g, '')).toBe(',');
  });

  it('does not force inner matches between unrelated statements sharing punctuation', () => {
    const result = wordDiffLines(['return first(arg);'], ['throw other(err);', 'halt();']);
    expect(result.old.flat().every((segment) => segment.kind === 'equal')).toBe(true);
    expect(result.new.flat().every((segment) => segment.kind === 'equal')).toBe(true);
  });

  it('preserves both the callback declaration and call across a one-to-four replacement', () => {
    expect(before).toEqual([
      '        requestRestart: (changed) => requestRestart(changed, closeServer),',
    ]);
    expect(after).toEqual([
      '        requestRestart: (changed) => {',
      '          if (canRestart()) rebuild.beginRestart();',
      '          requestRestart(changed, closeServer);',
      '        },',
    ]);
    const result = wordDiffLines(before, after);
    expect(result.old.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
      before,
    );
    expect(result.new.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
      after,
    );
    expect(changed(result.old[0])).toBe('');
    expect(changed(result.new[0]).trim()).toBe('{');
    expect(changed(result.new[1])).toContain('if (canRestart()) rebuild.beginRestart();');
    expect(changed(result.new[2]).trim()).toBe(';');
    expect(changed(result.new[3]).trim()).toBe('}');
  });

  it('uses the same preserved code when joining the callback back into one line', () => {
    const split = wordDiffLines(before, after);
    const joined = wordDiffLines(after, before);
    expect(joined.new).toEqual(split.old);
    expect(joined.old.map(changed)).toEqual(split.new.map(changed));
    expect(joined.old.flat().filter((segment) => segment.kind === 'added')).toEqual([]);
  });

  it('preserves blank lines and literal null characters while projecting segments', () => {
    const old = ['const label = "a\u0000b";'];
    const next = ['', ...old, ''];
    const result = wordDiffLines(old, next);
    expect(result.old.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
      old,
    );
    expect(result.new.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
      next,
    );
  });

  it('paints block marks even on lines without a layout counterpart and respects Word diff off', () => {
    prepareCommentStates(demoFileDiff, 'typescript');
    const paint = (
      index: number,
      useWordDiff = true,
      paintRange?: { start: number; end: number },
    ) => {
      const line = hunk.lines[index];
      return highlightedLineHtml({
        text: line.content,
        language: 'typescript',
        side: line.kind === 'deletion' ? 'old' : 'new',
        inComment: false,
        useWordDiff,
        line,
        paintRange,
      });
    };
    expect(paint(0)).not.toContain('bg-diff-word-del');
    expect(paint(1)).toContain('bg-diff-word-add');
    expect(paint(2)).toContain('bg-diff-word-add');
    const semicolon = hunk.lines[3].content.indexOf(';');
    expect(paint(3, true, { start: 10, end: semicolon })).not.toContain('bg-diff-word-add');
    expect(paint(3, true, { start: semicolon, end: semicolon + 1 })).toContain('bg-diff-word-add');
    expect(paint(2, false)).not.toContain('bg-diff-word-add');
    expect(paint(1)).toContain('requestRestart');
  });

  it('keeps the earlier single-line import highlight when block preparation is enabled', () => {
    prepareCommentStates(demoFileDiff, 'typescript');
    const imports = demoFileDiff.hunks.find((item) => item.oldStart === 12000)!;
    const line = imports.lines[1];
    const paint = (start: number, end: number) =>
      highlightedLineHtml({
        text: line.content,
        other: imports.lines[0].content,
        language: 'typescript',
        side: 'new',
        inComment: false,
        useWordDiff: true,
        line,
        paintRange: { start, end },
      });
    expect(paint(9, 18)).toContain('bg-diff-word-add');
    expect(paint(18, line.content.length)).not.toContain('bg-diff-word-add');
  });

  it('registers and paints split blocks through desktop syntax preparation too', () => {
    const copy = {
      ...demoFileDiff,
      hunks: [{ ...hunk, lines: hunk.lines.map((line) => ({ ...line })) }],
    };
    diffHighlightLines(copy, 'typescript');
    const line = copy.hunks[0].lines[1];
    const desktop = Object.getOwnPropertyDescriptor(window, '__TAURI_INTERNALS__');
    Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
    try {
      const html = highlightedLineHtml({
        text: line.content,
        language: 'typescript',
        side: 'new',
        inComment: false,
        useWordDiff: true,
        line,
      });
      expect(html).toContain('bg-diff-word-add');
      expect(html).toContain('requestRestart');
    } finally {
      if (desktop) Object.defineProperty(window, '__TAURI_INTERNALS__', desktop);
      else Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
    }
  });

  it('keeps the existing character cap for the entire split block', () => {
    const before = ['return value;'];
    const after = [`// ${'x'.repeat(200_000)}`, ...before];
    const result = wordDiffLines(before, after);
    expect(result.old.flat().every((segment) => segment.kind === 'equal')).toBe(true);
    expect(result.new.flat().every((segment) => segment.kind === 'equal')).toBe(true);
    expect(result.new.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
      after,
    );
  });
});

describe('word diff reconstruction at generated boundaries', () => {
  it('keeps empty sides distinct from empty lines', () => {
    for (const [before, after] of [
      [[], ['']],
      [[''], []],
      [[], ['first', '', 'last']],
      [['', 'first', ''], []],
    ]) {
      const result = wordDiffLines(before, after);
      expect(
        result.old.map((segments) => segments.map((segment) => segment.text).join('')),
      ).toEqual(before);
      expect(
        result.new.map((segments) => segments.map((segment) => segment.text).join('')),
      ).toEqual(after);
    }
  });

  it('preserves exact text, segment direction and shared content across deterministic edits', () => {
    const tokens = [
      'logPath',
      'logPathText',
      '$value',
      'HTTPServer',
      'snake_case',
      '用户',
      'café',
      '😀',
      '\u0000',
      ' ',
      '\t',
      '\n',
      '\r\n',
      '(',
      ')',
      ',',
      ';',
    ];
    let seed = 1729;
    const choose = (count: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % count;
    };
    const content = (segments: ReturnType<typeof wordDiff>['old']) =>
      segments
        .filter((segment) => segment.kind === 'equal')
        .map((segment) => segment.text)
        .join('')
        .replace(/[^\p{L}\p{M}\p{N}_]/gu, '');
    for (let i = 0; i < 160; i++) {
      const parts = Array.from({ length: 8 }, () => tokens[choose(tokens.length)]);
      const edited = [...parts];
      edited.splice(choose(edited.length + 1), choose(3), tokens[choose(tokens.length)]);
      const before = parts.join('');
      const after = edited.join('');
      const result = wordDiff(before, after);
      expect(result.old.map((segment) => segment.text).join('')).toBe(before);
      expect(result.new.map((segment) => segment.text).join('')).toBe(after);
      expect(result.old.every((segment) => segment.kind !== 'added')).toBe(true);
      expect(result.new.every((segment) => segment.kind !== 'removed')).toBe(true);
      // Conservative fallback paints both inputs as equal without asserting alignment.
      if (
        result.old.some((segment) => segment.kind === 'removed') ||
        result.new.some((segment) => segment.kind === 'added')
      ) {
        expect(content(result.old)).toBe(content(result.new));
      }
      const block = wordDiffLines(before.split('\n'), after.split('\n'));
      expect(block.old.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
        before.split('\n'),
      );
      expect(block.new.map((segments) => segments.map((segment) => segment.text).join(''))).toEqual(
        after.split('\n'),
      );
    }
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
