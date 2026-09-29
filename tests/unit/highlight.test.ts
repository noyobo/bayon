import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DiffLine } from '@bayon/core';
import {
  displayLineContent,
  embeddedDiffLanguages,
  embeddedLanguages,
  highlightFileLines,
  highlightLine,
  highlightLineState,
  highlightWindow,
  languageOf,
  MAX_HIGHLIGHT_LENGTH,
  MAX_TOKEN_LENGTH,
  MONO_CHAR_W,
  sliceHtml,
  supportsBlockComments,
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
    expect(wholeLineIsComment(middle.html)).toBe(true);
    expect(text(middle.html)).toBe(
      ' * Free Bet funding dimension. Stored and transmitted PascalCase.',
    );

    const close = highlightLineState(' */', 'typescript', true);
    expect(close.endsInComment).toBe(false);
    expect(wholeLineIsComment(close.html)).toBe(true);

    const code = highlightLineState('export enum EnumSponsorType {', 'typescript', false);
    expect(code.endsInComment).toBe(false);
    expect(code.html).toContain('hljs-keyword');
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

  it('leaves a line over the token cap as plain text', () => {
    const code = 'const x = 1; '.repeat(80);
    expect(code.length).toBeGreaterThan(MAX_TOKEN_LENGTH);
    const { html, endsInComment } = highlightLineState(code, 'javascript');
    expect(endsInComment).toBe(false);
    expect(html).not.toContain('hljs-');
  });

  it('defers a cache miss and still tokenizes that line later', () => {
    const code = 'const deferredGate = 1;';
    const skipped = highlightLineState(code, 'typescript', false, true);
    expect(skipped.html).not.toContain('hljs-');
    expect(text(skipped.html)).toBe(code);
    const colored = highlightLineState(code, 'typescript', false, false);
    expect(colored.html).toContain('hljs-keyword');
    const held = highlightLineState(code, 'typescript', false, true);
    expect(held.html).toContain('hljs-keyword');
  });

  it('keeps a long continued comment without tokenizing it', () => {
    const code = ` * ${'word '.repeat(300)}`;
    expect(code.length).toBeGreaterThan(MAX_TOKEN_LENGTH);
    const line = highlightLineState(code, 'typescript', true);
    expect(line.endsInComment).toBe(true);
    expect(line.html.startsWith('<span class="hljs-comment">')).toBe(true);
    expect(line.html).not.toContain('hljs-keyword');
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

  it('slices a tokenized line and keeps that line cached', () => {
    const code = 'const paneToken = 1;';
    const windowed = highlightWindow(code, 'typescript', false, 6, 15);
    expect(text(windowed)).toBe('paneToken');
    expect(windowed).not.toContain('const');
    const keyword = highlightWindow(code, 'typescript', false, 0, 5, true);
    expect(text(keyword)).toBe('const');
    expect(keyword).toContain('hljs-keyword');
    const fresh = 'const freshDeferLine = 1;';
    const skipped = highlightWindow(fresh, 'typescript', false, 0, 5, true);
    expect(text(skipped)).toBe('const');
    expect(skipped).not.toContain('hljs-');
  });

  it('slices html by source characters', () => {
    const html = '<span class="hljs-keyword">const</span> name';
    expect(sliceHtml(html, 6, 10)).toBe('name');
    expect(sliceHtml(html, 0, 5)).toBe('<span class="hljs-keyword">const</span>');
    expect(sliceHtml(html, 2, 5)).toBe('<span class="hljs-keyword">nst</span>');
    expect(sliceHtml('a&amp;b', 1, 2)).toBe('&amp;');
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
    expect(languageOf('repo/.gitignore')).toBe('properties');
    expect(languageOf('.editorconfig')).toBe('properties');
    expect(languageOf('Dockerfile')).toBe('dockerfile');
    expect(languageOf('path/Makefile')).toBe('makefile');
    expect(languageOf('CMakeLists.txt')).toBe('cmake');
    expect(languageOf('tool.cmake')).toBe('cmake');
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
    expect(languageOf('App.svelte')).toBe('xml');
    expect(languageOf('Cargo.toml')).toBe('ini');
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

  it('colors a loaded vue file from the textmate grammar', () => {
    const painted = highlightFileLines(
      [
        '<template>',
        '  {{ label }} ({{ n + 1 }})',
        '  @click="step()"',
        '</template>',
        '<script lang="ts">',
        'const n: number = 1',
        '</script>',
        '<style lang="scss">',
        '$accent: #fff;',
        '</style>',
      ],
      'xml',
    );
    expect(painted).not.toBeNull();
    expect(painted?.[1]?.html).toContain('hljs-number');
    expect(text(painted?.[1]?.html ?? '')).toContain('{{ label }} ({{ n + 1 }})');
    expect(painted?.[2]?.html).toContain('hljs-title');
    expect(painted?.[5]?.html).toContain('hljs-keyword');
    expect(painted?.[8]?.html).toContain('hljs-variable');
  });
});
