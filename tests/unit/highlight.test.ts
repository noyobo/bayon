import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type DiffLine, pairHunkLines } from '@bayon/core';
import { DEMO_PAIR_SIDES_PATH, demoFileDiffFor } from '@/core/demo';
import {
  diffHighlightLines,
  highlightedLineHtml,
  prepareCommentStates,
  startsInComment,
} from '@/features/diff/render/diffShared';
import {
  displayLineContent,
  embeddedDiffLanguages,
  embeddedLanguages,
  HIGHLIGHT_PARSE_CHARS,
  highlightBatchTooLarge,
  highlightInvokeParts,
  highlightLine,
  highlightLineState,
  htmlFromRuns,
  languageOf,
  MAX_HIGHLIGHT_LENGTH,
  MAX_REASONABLE_DIFF_CHARS,
  MONO_CHAR_W,
  rememberLineRuns,
  runsFor,
  sliceClassifyRequest,
  supportsBlockComments,
  uncoveredSpan,
  windowedLineContent,
} from '@/shared/highlight';

const text = (html: string) => html.replace(/<[^>]+>/g, '');
const wholeLineIsComment = (html: string) =>
  /^<span class="hljs-comment">/.test(html) && !/hljs-(keyword|title|string|built_in)/.test(html);

describe('highlightLineState', () => {
  it('carries a JSDoc block across lines and closes it on */', () => {
    const open = highlightLineState('/**', 'typescript');
    expect(open.endsInComment).toBe(true);

    const middle = highlightLineState(
      ' * Free Bet funding dimension. Stored and transmitted PascalCase.',
      'typescript',
      true,
    );
    expect(middle.endsInComment).toBe(true);
    expect(middle.html).toContain('hljs-comment');
    expect(text(middle.html)).toBe(
      ' * Free Bet funding dimension. Stored and transmitted PascalCase.',
    );

    const close = highlightLineState(' */', 'typescript', true);
    expect(close.endsInComment).toBe(false);
    expect(close.html).toContain('hljs-comment');

    const code = highlightLineState('export enum EnumSponsorType {', 'typescript', false);
    expect(code.endsInComment).toBe(false);
    expect(code.html).toContain('hljs-keyword');
  });

  it('paints the pairSides diff documentation with syntax colors', () => {
    const diff = demoFileDiffFor(DEMO_PAIR_SIDES_PATH);
    prepareCommentStates(diff, 'typescript');
    const paint = (content: string, other: string | null = null) => {
      const line = diff.hunks
        .flatMap((hunk) => hunk.lines)
        .find((item) => item.content === content);
      expect(line).toBeDefined();
      return highlightedLineHtml({
        text: line!.content,
        other,
        language: 'typescript',
        side: line!.kind === 'deletion' ? 'old' : 'new',
        inComment: startsInComment(line!),
        useWordDiff: other != null,
      });
    };

    const dice = paint(' * Token Dice distance. 0 is the same bag of tokens, 1 shares nothing.');
    expect(dice).toContain('hljs-comment');
    expect(text(dice)).toContain('0');

    const gap = paint(
      ' * A single replaced line still pairs (see `alignGap`), so this only decides',
    );
    expect(text(gap)).toContain('alignGap');
    expect(gap).toContain('hljs-comment');

    const link = paint(
      ' * Otherwise the first later line under {@link MAX_LINE_DISTANCE} wins, and',
      ' * Otherwise the first later line at {@link PAIR_SIMILARITY} or above wins, and',
    );
    expect(text(link)).toContain('MAX_LINE_DISTANCE');
    expect(link).toContain('hljs-comment');

    const code = paint('const MAX_LINE_DISTANCE = 0.4;');
    expect(code).toContain('hljs-keyword');
    expect(code).not.toContain('hljs-comment');
  });

  it('keeps function and const tokens on the collapsed pairSides hunk', () => {
    const diff = demoFileDiffFor(DEMO_PAIR_SIDES_PATH);
    prepareCommentStates(diff, 'typescript');
    const desktop = diffHighlightLines(diff, 'typescript');
    let cursor = 0;
    const seen = new Set<string>();
    for (const hunk of diff.hunks) {
      expect(desktop[cursor]?.fresh).toBe(true);
      if (hunk.lines.length > 1) expect(desktop[cursor + 1]?.fresh).toBeUndefined();
      cursor += hunk.lines.length;
      for (const pair of pairHunkLines(hunk)) {
        for (const line of [pair.left, pair.right]) {
          if (!line) continue;
          const mark = line.content.includes('const WORD')
            ? 'word'
            : line.content.includes('function tokenDistance')
              ? 'tokenDistance'
              : line.content.includes('function wordsOf')
                ? 'wordsOf'
                : line.content.includes('function lineSimilarity')
                  ? 'lineSimilarity'
                  : line.content.includes('const total')
                    ? 'total'
                    : line.content.includes('return out')
                      ? 'return'
                      : '';
          if (!mark) continue;
          const html = highlightedLineHtml({
            text: line.content,
            other: (line === pair.left ? pair.right : pair.left)?.content,
            language: 'typescript',
            side: line.kind === 'deletion' ? 'old' : 'new',
            inComment: startsInComment(line),
            useWordDiff: true,
          });
          expect(startsInComment(line)).toBe(false);
          expect(html).toContain('hljs-keyword');
          expect(html).not.toContain('hljs-comment');
          if (mark === 'word') expect(html).toContain('hljs-regexp');
          seen.add(mark);
        }
      }
    }
    expect([...seen].sort()).toEqual(
      ['lineSimilarity', 'return', 'tokenDistance', 'total', 'word', 'wordsOf'].sort(),
    );
  });

  it('keeps function and const colors when word diff splits the line', () => {
    const html = highlightedLineHtml({
      text: 'function tokenDistance(a: readonly string[], b: readonly string[]): number {',
      other: 'function wordDistance(a: readonly string[], b: readonly string[]): number {',
      language: 'typescript',
      side: 'old',
      inComment: false,
      useWordDiff: true,
    });
    expect(html).toContain('hljs-keyword">function');
    expect(html).toContain('hljs-title function_">token');
    expect(html).toContain('hljs-title function_">Distance');
    expect(text(html)).toContain('tokenDistance');
    expect(html).toContain('bg-diff-word-del');

    const decl = highlightedLineHtml({
      text: '  const total = a.length + b.length;',
      other: '  const left = wordsOf(a);',
      language: 'typescript',
      side: 'old',
      inComment: false,
      useWordDiff: true,
    });
    expect(decl).toContain('hljs-keyword">const');
    expect(decl).toContain('total');
  });

  it('does not carry a /* that is glued to a word, such as JSX text like feature/*', () => {
    const jsx = highlightLineState(
      `<span className="font-mono">feature/*</span> → <span className="font-mono">[{'{suffix}'}]</span>.`,
      'typescript',
    );
    expect(jsx.endsInComment).toBe(false);
    expect(
      highlightLineState('const glob = pattern + "/" + name/*', 'typescript').endsInComment,
    ).toBe(false);
    expect(highlightLineState('const x = 1; /* trailing note', 'typescript').endsInComment).toBe(
      true,
    );
    expect(highlightLineState('run(/* inline start', 'typescript').endsInComment).toBe(true);
    expect(highlightLineState('/* at line start', 'typescript').endsInComment).toBe(true);
  });

  it('does not treat line comments or glob strings as open block comments', () => {
    expect(highlightLineState('// just a note', 'typescript').endsInComment).toBe(false);
    expect(
      highlightLineState("const files = glob('src/**/*.ts');", 'typescript').endsInComment,
    ).toBe(false);
    expect(highlightLineState('const a = 1; /* trailing */', 'typescript').endsInComment).toBe(
      false,
    );
  });

  it('resumes code after the comment closes mid-line', () => {
    const line = highlightLineState(' end of note */ const after = 1;', 'typescript', true);
    expect(line.endsInComment).toBe(false);
    expect(line.html.startsWith('<span class="hljs-comment">')).toBe(true);
    expect(line.html).toContain('hljs-keyword');
    expect(text(line.html)).toBe(' end of note */ const after = 1;');
  });

  it('handles html comments with the xml opener', () => {
    expect(highlightLineState('<!-- header', 'xml').endsInComment).toBe(true);
    const inner = highlightLineState('  still a comment <b>not a tag</b>', 'xml', true);
    expect(inner.endsInComment).toBe(true);
    expect(inner.html).not.toContain('hljs-tag');
    expect(text(inner.html)).toBe('  still a comment &lt;b&gt;not a tag&lt;/b&gt;');
    expect(highlightLineState('done -->', 'xml', true).endsInComment).toBe(false);
  });

  it('paints only the first 5000 characters of a long line', () => {
    const code = `x`.repeat(MAX_HIGHLIGHT_LENGTH + 2000);
    const { html } = highlightLineState(code, 'javascript');
    expect(text(html).length).toBe(MAX_HIGHLIGHT_LENGTH);
    expect(displayLineContent(code).length).toBe(MAX_HIGHLIGHT_LENGTH);
  });

  it('windows a long line to the visible viewport', () => {
    const code = 'abcdefghijklmnopqrstuvwxyz'.repeat(20);
    const viewport = MONO_CHAR_W * 10;
    expect(windowedLineContent(code, 0, viewport).length).toBe(14);
    expect(windowedLineContent(code, MONO_CHAR_W * 10, viewport)).toBe(code.slice(10, 24));
    expect(windowedLineContent('short', 0, 960)).toBe('short');
  });

  it('slices cached runs to the visible columns', () => {
    const runs = [
      { start: 0, end: 5, className: 'hljs-keyword' },
      { start: 6, end: 10, className: 'hljs-title' },
    ];
    const html = htmlFromRuns('const name = 1;', runs, 6, 10);
    expect(text(html)).toBe('name');
    expect(html).toContain('hljs-title');
    expect(html).not.toContain('const');
    const marked = htmlFromRuns('const name = 1;', runs, 0, 15, {
      className: 'bg-diff-word-add',
      ranges: [{ start: 6, end: 10 }],
    });
    expect(marked).toContain('bg-diff-word-add');
    expect(text(marked)).toBe('const name = 1;');
  });

  it('keeps the heading emoji intact with desktop UTF-16 run offsets', () => {
    const line = '## 1. 资源包管理 🧩';
    const html = htmlFromRuns(
      line,
      [{ start: 0, end: 14, className: 'hljs-section' }],
      0,
      line.length,
    );
    expect(html).toBe(`<span class="hljs-section">${line}</span>`);
  });

  it('keeps a later horizontal slice beside the prefix', () => {
    const key = {};
    rememberLineRuns([key], [[{ start: 0, end: 5, className: 'hljs-keyword' }]], {
      froms: [0],
      widths: [240],
    });
    expect(uncoveredSpan(key, 0, 240)).toBeNull();
    expect(uncoveredSpan(key, 200, 400)).toEqual({ start: 240, end: 400 });
    rememberLineRuns([key], [[{ start: 0, end: 4, className: 'hljs-string' }]], {
      froms: [300],
      widths: [4],
    });
    const html = htmlFromRuns(`${'const'.padEnd(300, ' ')}name`, runsFor(key), 298, 304);
    expect(html).toContain('hljs-string');
    expect(text(html)).toBe('  name');
  });

  it('requests a fresh slice only past the prefix and only for visible lines', () => {
    const lines = [{ text: 'a'.repeat(500) }, { text: 'short' }, { text: 'b'.repeat(500) }];
    const open = (_index: number, from: number, to: number) =>
      from < to ? { start: from, end: to } : null;
    expect(
      sliceClassifyRequest(lines, [0, 1, 2], { from: 0, to: HIGHLIGHT_PARSE_CHARS }, open),
    ).toEqual([]);
    const width = 400 - HIGHLIGHT_PARSE_CHARS;
    expect(sliceClassifyRequest(lines, [0], { from: 200, to: 400 }, open)).toEqual([
      { index: 0, text: 'a'.repeat(width), from: HIGHLIGHT_PARSE_CHARS, fresh: true },
    ]);
    expect(
      sliceClassifyRequest(lines, [0, 2], { from: 200, to: 400 }, (index, from, to) =>
        index === 0 ? null : { start: from, end: to },
      ),
    ).toEqual([{ index: 2, text: 'b'.repeat(width), from: HIGHLIGHT_PARSE_CHARS, fresh: true }]);
    expect(sliceClassifyRequest(lines, [1], { from: 200, to: 400 }, open)).toEqual([]);
  });

  it('highlights a less variable and selector', () => {
    expect(languageOf('styles/theme.less')).toBe('less');
    expect(supportsBlockComments('less')).toBe(true);
    const variable = highlightLineState('@color: #fff;', 'less');
    expect(variable.html).toContain('hljs-variable');
    expect(variable.html).toContain('hljs-number');
    const rule = highlightLineState('.btn { color: red; }', 'less');
    expect(rule.html).toContain('hljs-selector-class');
    expect(rule.html).toContain('hljs-attribute');
  });

  it('maps aliases and basenames for common config and style files', () => {
    expect(languageOf('src/util.cts')).toBe('typescript');
    expect(languageOf('readme.markdown')).toBe('markdown');
    expect(languageOf('types/foo.pyi')).toBe('python');
    expect(languageOf('App.kts')).toBe('kotlin');
    expect(languageOf('board.ino')).toBe('cpp');
    expect(languageOf('index.htm')).toBe('xml');
    expect(languageOf('styles/app.scss')).toBe('scss');
    expect(languageOf('config/app.ini')).toBe('ini');
    expect(languageOf('messages.properties')).toBe('properties');
    expect(languageOf('repo/.gitignore')).toBe('.gitignore');
    expect(languageOf('.editorconfig')).toBe('.editorconfig');
    expect(languageOf('src/main.zig')).toBe('zig');
    expect(languageOf('Gemfile')).toBe('gemfile');
    expect(languageOf('notes.txt')).toBeNull();
    expect(languageOf('Dockerfile')).toBe('dockerfile');
    expect(languageOf('path/Makefile')).toBe('makefile');
    expect(languageOf('CMakeLists.txt')).toBe('cmake');
    expect(languageOf('tool.cmake')).toBe('cmake');
  });

  it('paints markdown structure with the shared roles', () => {
    expect(highlightLine('# Title', 'markdown')).toContain('hljs-section');
    expect(highlightLine('**bold** and *em*', 'markdown')).toContain('hljs-strong');
    expect(highlightLine('**bold** and *em*', 'markdown')).toContain('hljs-emphasis');
    expect(highlightLine('use `code`', 'markdown')).toContain('hljs-code');
  });

  it('highlights scss variables and dockerfile keywords', () => {
    expect(supportsBlockComments('scss')).toBe(true);
    const scssLine = highlightLineState('$color: #fff;', 'scss');
    expect(scssLine.html).toContain('hljs-variable');
    const docker = highlightLineState('FROM node:20-alpine', 'dockerfile');
    expect(docker.html).toContain('hljs-keyword');
    const ignore = highlightLineState('node_modules/', 'properties');
    expect(text(ignore.html)).toBe('node_modules/');
  });

  it('colours astro frontmatter and script or style blocks in markup files', () => {
    expect(languageOf('src/components/Hero.astro')).toBe('astro');
    expect(languageOf('App.svelte')).toBe('svelte');
    expect(languageOf('App.vue')).toBe('vue');
    expect(languageOf('Cargo.toml')).toBe('toml');
    expect(supportsBlockComments('astro')).toBe(true);
    expect(highlightLineState('<Header title="x" />', 'astro').html).toContain('hljs-tag');
    const syntax = readFileSync(
      join(import.meta.dir, '../../packages/design-system/src/tokens/syntax.css'),
      'utf8',
    );
    expect(syntax).toContain('.hljs-tag');
    expect(syntax).toContain('.hljs-name');
    const mustache = highlightLine('    {{ label }} ({{ n + 1 }})', 'xml');
    expect(mustache).toContain('hljs-number');
    expect(text(mustache)).toContain('{{ label }} ({{ n + 1 }})');
    const directive = highlightLine('    @click="step()"', 'xml');
    expect(directive).toContain('hljs-title');
    expect(highlightLine('const n: number = 1', 'typescript')).toContain('hljs-keyword');

    expect(
      embeddedLanguages(
        ['---', "import x from './x';", 'const n = 1;', '---', '<div>{n}</div>'],
        'astro',
      ),
    ).toEqual(['astro', 'typescript', 'typescript', 'astro', 'astro']);
    expect(embeddedLanguages(['<div />', '---'], 'astro')).toEqual(['astro', 'astro']);
    expect(embeddedLanguages(['---', 'x'], 'typescript')).toBeNull();

    expect(
      embeddedLanguages(
        [
          '<div />',
          '<script>',
          'const a = 1;',
          '</script>',
          '<style>',
          'a { b: c }',
          '</style>',
          '<p />',
        ],
        'astro',
      ),
    ).toEqual(['astro', 'astro', 'typescript', 'astro', 'astro', 'css', 'astro', 'astro']);
    expect(
      embeddedLanguages(
        [
          '<script lang="ts">',
          'let n: number;',
          '</script>',
          '<style lang="scss">',
          '$x: 1;',
          '</style>',
        ],
        'xml',
      ),
    ).toEqual(['xml', 'typescript', 'xml', 'xml', 'scss', 'xml']);
    expect(embeddedLanguages(['<script>', 'var v;', '</script>'], 'xml')).toEqual([
      'xml',
      'javascript',
      'xml',
    ]);
    expect(embeddedLanguages(['<script src="a.js"></script>', 'text'], 'xml')).toEqual([
      'xml',
      'xml',
    ]);
    expect(embeddedLanguages(['<div>', 'plain'], 'css')).toBeNull();
  });

  it('reads a mid-file hunk back to its script closer and frontmatter from the top', () => {
    const ctx = (oldLineNo: number, newLineNo: number, content: string): DiffLine => ({
      kind: 'context',
      oldLineNo,
      newLineNo,
      content,
    });
    const add = (newLineNo: number, content: string): DiffLine => ({
      kind: 'addition',
      oldLineNo: null,
      newLineNo,
      content,
    });
    const hunk = (lines: DiffLine[]) => ({
      header: '',
      oldStart: lines[0]?.oldLineNo ?? 1,
      oldLines: 0,
      newStart: lines[0]?.newLineNo ?? 1,
      newLines: 0,
      lines,
    });

    const marked = embeddedDiffLanguages(
      [
        hunk([
          ctx(30, 30, '  menu.classList.add("x");'),
          add(31, '  done();'),
          ctx(31, 32, '</script>'),
          ctx(32, 33, '<p />'),
        ]),
      ],
      'astro',
    );
    expect([...marked!.entries()].map(([line, lang]) => [line.content, lang])).toEqual([
      ['  menu.classList.add("x");', 'typescript'],
      ['  done();', 'typescript'],
    ]);

    const top = [
      ctx(1, 1, '---'),
      ctx(2, 2, "import a from 'a';"),
      add(3, 'const b = 2;'),
      ctx(3, 4, '---'),
      ctx(4, 5, '<a href={b} />'),
    ];
    const front = embeddedDiffLanguages([hunk(top)], 'astro');
    expect([...front!.keys()].map((line) => line.content)).toEqual([
      "import a from 'a';",
      'const b = 2;',
    ]);
    const beforeFence = embeddedDiffLanguages(
      [hunk([ctx(2, 2, "import a from 'a';"), ctx(3, 3, '---')])],
      'astro',
    );
    expect([...beforeFence!.keys()].map((line) => line.content)).toEqual(["import a from 'a';"]);
    expect(embeddedDiffLanguages([hunk(top)], 'css')).toBeNull();
  });

  const ctx = (oldLineNo: number, newLineNo: number, content: string): DiffLine => ({
    kind: 'context',
    oldLineNo,
    newLineNo,
    content,
  });
  const add = (newLineNo: number, content: string): DiffLine => ({
    kind: 'addition',
    oldLineNo: null,
    newLineNo,
    content,
  });
  const del = (oldLineNo: number, content: string): DiffLine => ({
    kind: 'deletion',
    oldLineNo,
    newLineNo: null,
    content,
  });
  const hunk = (lines: DiffLine[]) => {
    const oldNos = lines.flatMap((line) => (line.oldLineNo == null ? [] : [line.oldLineNo]));
    const newNos = lines.flatMap((line) => (line.newLineNo == null ? [] : [line.newLineNo]));
    return {
      header: '',
      oldStart: oldNos[0] ?? 0,
      oldLines: oldNos.length,
      newStart: newNos[0] ?? 0,
      newLines: newNos.length,
      lines,
    };
  };

  const vueFile = [
    '<template>',
    '  <button>{{ n }}</button>',
    '</template>',
    '<script lang="ts">',
    'const n: number = 1',
    'const label: string = "ok"',
    '</script>',
    '<style lang="scss">',
    '$accent: #fff;',
    '</style>',
  ];

  it('keeps lang from the file when the hunk has no tags', () => {
    expect(
      embeddedLanguages(['<script lang="tsx">', 'const n: number = 1', '</script>'], 'xml'),
    ).toEqual(['xml', 'typescript', 'xml']);
    const inside = embeddedDiffLanguages(
      [hunk([ctx(5, 5, 'const n: number = 1'), add(6, 'const label: string = "ok"')])],
      'xml',
      { newLines: vueFile },
    );
    expect([...inside!.values()]).toEqual(['typescript', 'typescript']);

    const closer = embeddedDiffLanguages(
      [hunk([ctx(5, 5, 'const n: number = 1'), ctx(7, 7, '</script>')])],
      'xml',
      { newLines: vueFile },
    );
    expect(closer!.get(closer!.keys().next().value!)).toBe('typescript');

    const style = embeddedDiffLanguages(
      [hunk([ctx(9, 9, '$accent: #fff;'), ctx(10, 10, '</style>')])],
      'xml',
      { newLines: vueFile },
    );
    expect(style!.get(style!.keys().next().value!)).toBe('scss');

    const later = embeddedDiffLanguages(
      [
        hunk([ctx(4, 4, '<script lang="ts">'), add(5, 'const n: number = 1')]),
        hunk([ctx(6, 6, 'const label: string = "ok"')]),
      ],
      'xml',
      { newLines: vueFile },
    );
    expect([...later!.values()]).toEqual(['typescript', 'typescript']);
  });

  it('colours a deleted script line from the old file', () => {
    const removed = embeddedDiffLanguages([hunk([del(5, 'const n: number = 1')])], 'xml', {
      oldLines: vueFile,
    });
    expect([...removed!.values()]).toEqual(['typescript']);
  });

  it('does not treat a script closer inside a string as the end of the block', () => {
    const marked = embeddedDiffLanguages(
      [
        hunk([
          ctx(12, 12, "const html = '<div>'"),
          ctx(13, 13, "const end = '</script>'"),
          ctx(14, 14, 'const after = 1'),
        ]),
      ],
      'xml',
    );
    expect(marked!.size).toBe(0);
  });

  it('carries an open script into the next hunk only when the hunks touch', () => {
    const touch = embeddedDiffLanguages(
      [
        hunk([ctx(4, 4, '<script lang="ts">'), ctx(5, 5, 'const n: number = 1')]),
        hunk([ctx(6, 6, 'const label: string = "ok"')]),
      ],
      'xml',
    );
    expect([...touch!.values()]).toEqual(['typescript', 'typescript']);

    const gap = embeddedDiffLanguages(
      [
        hunk([ctx(4, 4, '<script lang="ts">'), add(5, 'const n: number = 1')]),
        hunk([ctx(30, 30, 'const label: string = "ok"')]),
      ],
      'xml',
    );
    expect([...gap!.values()]).toEqual(['typescript']);
  });

  it('ignores the continuation flag for languages without block comments', () => {
    expect(supportsBlockComments('python')).toBe(false);
    const line = highlightLineState('x = 1', 'python', true);
    expect(line.html).toContain('x');
    expect(line.endsInComment).toBe(false);
  });
});

describe('highlight invoke size', () => {
  it('sends the tail only while the line stays within the display cap', () => {
    const under = highlightInvokeParts(`${'a'.repeat(HIGHLIGHT_PARSE_CHARS)}/*`);
    expect(under.text.length).toBe(HIGHLIGHT_PARSE_CHARS);
    expect(under.tail).toBe('/*');

    const over = highlightInvokeParts('a'.repeat(MAX_HIGHLIGHT_LENGTH + 1));
    expect(over.text.length).toBe(HIGHLIGHT_PARSE_CHARS);
    expect(over.tail).toBe('');
  });

  it('does not invoke classify once the batch reaches the reasonable diff size', () => {
    expect(highlightBatchTooLarge([{ text: 'const x = 1;' }])).toBe(false);
    const line = 'a'.repeat(1000);
    const n = Math.ceil(MAX_REASONABLE_DIFF_CHARS / line.length);
    expect(highlightBatchTooLarge(Array.from({ length: n }, () => ({ text: line })))).toBe(true);
  });
});
