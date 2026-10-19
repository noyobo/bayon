import { describe, expect, it } from 'bun:test';
import {
  filePatternError,
  normalizeFilePattern,
  resolveFileAssociation,
  sanitizeFileAssociations,
} from '@bayon/core/fileAssociations';
import {
  DEMO_MINI_SCRIPT_PATHS,
  DEMO_MINI_SCRIPT_TEXT,
  DEMO_SYNTAX_REPO_PATH,
  DEMO_WXML_PATH,
  DEMO_WXML_TEXT,
  demoCommitSelectionDiff,
} from '@/core/demo';
import { withFileTypeAliases } from '@/shared/fileTypeRegistry';
import {
  demoSyntaxLanguages,
  embeddedLanguages,
  highlightLine,
  languageOf,
  rememberLineRuns,
  reuseHighlightRuns,
  runsFor,
  uncoveredSpan,
} from '@/shared/highlight';

describe('file type associations', () => {
  it('uses JavaScript for mini-program script aliases in both catalogs and demo views', () => {
    const native = withFileTypeAliases([
      { id: 'javascript', label: 'JavaScript', extensions: ['js'] },
    ]);
    for (const extension of ['wxs', 'sjs']) {
      expect(languageOf(`miniapp/format.${extension}`)).toBe('javascript');
      expect(languageOf(`miniapp/FORMAT.${extension.toUpperCase()}`)).toBe('javascript');
      expect(native[0]?.extensions).toContain(extension);
      expect(
        demoSyntaxLanguages().find((language) => language.id === 'javascript')?.extensions,
      ).toContain(extension);
    }
    for (const path of DEMO_MINI_SCRIPT_PATHS) {
      const diff = demoCommitSelectionDiff(DEMO_SYNTAX_REPO_PATH, path);
      const lines = diff.hunks.flatMap((hunk) =>
        hunk.lines.filter((line) => line.kind !== 'deletion').map((line) => line.content),
      );
      expect(lines.join('\n')).toBe(DEMO_MINI_SCRIPT_TEXT);
      expect(diff.additions).toBe(1);
      expect(diff.deletions).toBe(1);
      expect(highlightLine(lines[0]!, languageOf(path))).toContain('hljs-keyword');
      expect(highlightLine(lines[1]!, languageOf(path))).toContain('hljs-string');
      expect(highlightLine(lines[1]!, languageOf(path))).toContain('hljs-number');
    }
  });

  it('normalizes shorthand and safely restores persisted settings', () => {
    expect(normalizeFilePattern(' .WXSS ')).toBe('*.wxss');
    expect(
      sanitizeFileAssociations([
        { pattern: '.wxss', language: 'css' },
        { pattern: '*.WXSS', language: 'plaintext' },
        { pattern: '../*.js', language: 'javascript' },
        { pattern: '*.ts', language: 4 },
        null,
      ]),
    ).toEqual([{ pattern: '*.wxss', language: 'plaintext' }]);
    expect(sanitizeFileAssociations(null)).toEqual([]);
    expect(filePatternError('src/*.ts')).not.toBeNull();
    expect(filePatternError('*.spec.?s')).toBeNull();
  });

  it('prefers exact names and specific wildcards independent of insertion order', () => {
    const rules = [
      { pattern: '*', language: 'plaintext' },
      { pattern: '*.wxml', language: 'wxml' },
      { pattern: 'home.wxml', language: 'xml' },
      { pattern: '*.page.wxml', language: 'javascript' },
    ];
    for (const order of [rules, [...rules].reverse()]) {
      expect(resolveFileAssociation('C:\\app\\HOME.WXML', order)).toBe('xml');
      expect(resolveFileAssociation('src/home.page.wxml', order)).toBe('javascript');
      expect(resolveFileAssociation('src/page.wxml', order)).toBe('wxml');
      expect(resolveFileAssociation('index.ts', order)).toBeNull();
    }
    expect(resolveFileAssociation('index.ts', [])).toBeUndefined();
  });

  it('overrides built-ins, supports Plain Text, and restores defaults on deletion', () => {
    expect(languageOf('pages/home.wxss')).toBe('css');
    expect(languageOf('pages/home.tyss')).toBe('css');
    expect(languageOf('pages/home.wxml')).toBe('wxml');
    expect(languageOf('pages/home.tyml')).toBe('wxml');
    expect(languageOf('pages/HOME.TYML')).toBe('wxml');
    expect(
      languageOf('pages/home.wxml', [{ pattern: '*.wxml', language: 'plaintext' }]),
    ).toBeNull();
    expect(languageOf('pages/home.custom', [{ pattern: '*.custom', language: 'wxml' }])).toBe(
      'wxml',
    );
    expect(languageOf('pages/home.custom', [])).toBeNull();
    expect(languageOf('Dockerfile', [{ pattern: 'dockerfile', language: 'css' }])).toBe('css');
  });

  it('drops native colors and coverage when the same lines change language', () => {
    const key = {};
    const previous = [{ key, text: 'const n = 1;', language: 'javascript', kind: 'context' }];
    rememberLineRuns([key], [[{ start: 0, end: 5, className: 'hljs-keyword' }]], {
      froms: [0],
      widths: [12],
    });
    reuseHighlightRuns(previous, [{ ...previous[0]!, language: null }]);
    expect(runsFor(key)).toBeUndefined();
    expect(uncoveredSpan(key, 0, 12)).toEqual({ start: 0, end: 12 });
  });
});

describe('WXML syntax', () => {
  it('uses WXML for the TYML demo and advertises the alias in the picker', () => {
    const path = 'miniapp/pages/home.tyml';
    const diff = demoCommitSelectionDiff(DEMO_SYNTAX_REPO_PATH, path);
    const lines = diff.hunks.flatMap((hunk) =>
      hunk.lines.filter((line) => line.kind !== 'deletion').map((line) => line.content),
    );
    expect(lines.join('\n')).toBe(DEMO_WXML_TEXT);
    expect(highlightLine(lines[1]!, languageOf(path))).toContain('hljs-number');
    expect(demoSyntaxLanguages().find((language) => language.id === 'wxml')?.extensions).toContain(
      'tyml',
    );
  });

  it('does not turn markup after an external WXS reference into JavaScript', () => {
    expect(
      embeddedLanguages(
        ['<wxs module="format" src="./format.wxs" />', '<view>{{ true }}</view>'],
        'wxml',
      ),
    ).toEqual(['wxml', 'wxml']);
  });

  it('colors expressions inside attributes and text without executing markup', () => {
    const html = highlightLine('<view wx:if="{{ count > 0 }}">{{ true }}</view>', 'wxml');
    expect(html).toContain('hljs-tag');
    expect(html).toContain('hljs-attr');
    expect(html).toContain('hljs-number');
    expect(html).toContain('hljs-literal');
    expect(html).not.toContain('<view');
    expect(highlightLine('<!-- {{ true }} -->', 'wxml')).not.toContain('hljs-literal');
    expect(highlightLine('<wxs module="m">var n = 1;</wxs>', 'wxml')).toContain('hljs-keyword');
  });

  it('keeps the demo distinct from XML and carries WXS through the fixture', () => {
    expect(demoSyntaxLanguages().some((language) => language.id === 'wxml')).toBe(true);
    const diff = demoCommitSelectionDiff(DEMO_SYNTAX_REPO_PATH, DEMO_WXML_PATH);
    const newLines = diff.hunks.flatMap((hunk) =>
      hunk.lines.filter((line) => line.kind !== 'deletion').map((line) => line.content),
    );
    expect(newLines.join('\n')).toBe(DEMO_WXML_TEXT);
    expect(diff.deletions).toBe(1);
    expect(diff.additions).toBe(1);
    const langs = embeddedLanguages(newLines, 'wxml');
    expect(langs?.[6]).toBe('javascript');
    expect(langs?.[7]).toBe('javascript');
    expect(langs?.[8]).toBe('wxml');
    const expression = newLines[1]!;
    expect(highlightLine(expression, 'wxml')).toContain('hljs-number');
    expect(highlightLine(expression, null)).not.toContain('hljs-number');
  });
});
