/**
 * highlight.js 11 vs TextMate vs Shiki `codeToHtml` vs the CodeMirror 5 mode
 * GitHub Desktop uses, on the Yarn deletion Diff. The line walkers carry
 * block-comment state and skip lines over 5_000 characters. Shiki highlights
 * the whole file in one call. Not part of `bun test`.
 *
 * Run: bun scripts/bench-highlight.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

const MAX_HIGHLIGHT_LENGTH = 5000;
const CACHE_MAX = 4000;
const OPENER = '/*';

const HLJS_LANGS = [
  'typescript',
  'javascript',
  'rust',
  'python',
  'go',
  'java',
  'csharp',
  'cpp',
  'css',
  'less',
  'scss',
  'xml',
  'json',
  'yaml',
  'bash',
  'markdown',
  'sql',
  'ruby',
  'php',
  'kotlin',
  'swift',
  'ini',
  'properties',
  'dockerfile',
  'makefile',
  'cmake',
] as const;

interface HighlightedLine {
  html: string;
  endsInComment: boolean;
}

interface ModeChain {
  scope?: string;
  className?: string;
  endRe?: RegExp;
  parent?: ModeChain;
}

interface HljsCore {
  registerLanguage(name: string, language: (hljs: unknown) => unknown): void;
  highlight(
    code: string,
    options: { language: string; ignoreIllegals: true },
  ): { value: string; _top?: unknown };
}

const GLUED_TO_WORD = /[\w$/>]$/;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function displayLineContent(content: string): string {
  return content.length > MAX_HIGHLIGHT_LENGTH ? content.slice(0, MAX_HIGHLIGHT_LENGTH) : content;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');
}

function openerGluedToCode(html: string): boolean {
  const index = html.lastIndexOf('<span class="hljs-comment">');
  if (index < 0) return false;
  const before = decodeEntities(html.slice(0, index).replace(/<[^>]+>/g, ''));
  return GLUED_TO_WORD.test(before);
}

function endsInBlockComment(top: unknown): boolean {
  let mode = top as ModeChain | undefined;
  while (mode) {
    if (mode.scope === 'comment' || mode.className === 'comment') {
      return mode.endRe instanceof RegExp && !mode.endRe.test('');
    }
    mode = mode.parent;
  }
  return false;
}

function hljsLineState(hljs: HljsCore): (code: string, state: boolean) => boolean {
  const cache = new Map<string, HighlightedLine>();
  return (code, startsInComment) => {
    if (code.length > MAX_HIGHLIGHT_LENGTH) {
      escapeHtml(displayLineContent(code));
      return false;
    }
    const continued = startsInComment;
    const key = `${continued ? 1 : 0} ${code}`;
    const cached = cache.get(key);
    if (cached !== undefined) {
      cache.delete(key);
      cache.set(key, cached);
      return cached.endsInComment;
    }
    let result: HighlightedLine;
    try {
      const out = hljs.highlight(continued ? OPENER + code : code, {
        language: 'javascript',
        ignoreIllegals: true,
      });
      let html = out.value;
      if (continued) {
        const escapedOpener = OPENER.replace(/</g, '&lt;');
        const index = html.indexOf(escapedOpener);
        if (index >= 0) html = html.slice(0, index) + html.slice(index + escapedOpener.length);
      }
      result = {
        html,
        endsInComment: endsInBlockComment(out._top) && !openerGluedToCode(out.value),
      };
    } catch {
      result = { html: escapeHtml(code), endsInComment: false };
    }
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(key, result);
    return result.endsInComment;
  };
}

function walk(lines: readonly string[], step: (line: string, state: boolean) => boolean): number {
  const t0 = performance.now();
  let state = false;
  for (const line of lines) state = step(line, state);
  return performance.now() - t0;
}

interface CmStream {
  eol(): boolean;
  pos: number;
  start: number;
  current(): string;
  next(): string | null;
}

interface CmMode {
  token(stream: CmStream, state: unknown): string | null;
  blankLine?(state: unknown): void;
}

interface CodeMirrorNs {
  getMode(options: { indentUnit: number }, spec: string): CmMode;
  startState(mode: CmMode): unknown;
  StringStream: new (text: string) => CmStream;
}

interface ShikiHighlighter {
  codeToHtml(
    code: string,
    options: { lang: string; theme: string; tokenizeMaxLineLength: number },
  ): string;
}

/** `@shikijs/*` is a desktop dependency; this script resolves from the repo root. */
const SHIKI = '../apps/desktop/node_modules/@shikijs';

/** GitHub Desktop's classifier: a CodeMirror 5 mode, state carried down the file. */
let cmSink = 0;
function cmWalk(lines: readonly string[], cm: CodeMirrorNs, mode: CmMode): number {
  const t0 = performance.now();
  const state = cm.startState(mode);
  for (const line of lines) {
    if (line.length > MAX_HIGHLIGHT_LENGTH) continue;
    if (line.length === 0) {
      mode.blankLine?.(state);
      continue;
    }
    const stream = new cm.StringStream(line);
    const parts: string[] = [];
    while (!stream.eol()) {
      const style = mode.token(stream, state);
      const text = escapeHtml(stream.current());
      parts.push(style ? `<span class="cm-${style}">${text}</span>` : text);
      if (stream.pos === stream.start) stream.next();
      else stream.start = stream.pos;
    }
    cmSink += parts.join('').length;
  }
  return performance.now() - t0;
}

const source = readFileSync(
  join(import.meta.dir, '../apps/desktop/public/demo/yarn-4.12.0.js'),
  'utf8',
);
const lines = source.split('\n');
const colored = lines.filter((line) => line.length <= MAX_HIGHLIGHT_LENGTH).length;

const hljsReady = performance.now();
const hljs = (await import('highlight.js/lib/core')).default as HljsCore;
for (const name of HLJS_LANGS) {
  const mod = (await import(`highlight.js/lib/languages/${name}`)) as {
    default: (hljs: unknown) => unknown;
  };
  hljs.registerLanguage(name, mod.default);
}
const hljsReadyMs = performance.now() - hljsReady;
const hljsStep = hljsLineState(hljs);

const shikiReady = performance.now();
const { createHighlighterCoreSync } = (await import(`${SHIKI}/core/dist/index.mjs`)) as {
  createHighlighterCoreSync: (options: {
    themes: readonly object[];
    langs: readonly object[];
    engine: object;
  }) => ShikiHighlighter;
};
const { createJavaScriptRegexEngine } = (await import(
  `${SHIKI}/engine-javascript/dist/index.mjs`
)) as { createJavaScriptRegexEngine: () => object };
const javascript = (
  (await import(`${SHIKI}/langs/dist/javascript.mjs`)) as { default: readonly object[] }
).default;
const shiki = createHighlighterCoreSync({
  themes: [
    {
      name: 'bayon',
      type: 'dark',
      colors: { 'editor.foreground': '#CCCCCC', 'editor.background': '#111111' },
      tokenColors: [],
    },
  ],
  langs: javascript,
  engine: createJavaScriptRegexEngine(),
});
const shikiReadyMs = performance.now() - shikiReady;

let shikiSink = 0;
function shikiWalk(): number {
  const t0 = performance.now();
  // Inclusive limit: lines of length 5000 are still tokenized, matching the other engines' `>`.
  shikiSink += shiki.codeToHtml(source, {
    lang: 'javascript',
    theme: 'bayon',
    tokenizeMaxLineLength: MAX_HIGHLIGHT_LENGTH + 1,
  }).length;
  return performance.now() - t0;
}

const tmReady = performance.now();
const { highlightLineState } = await import('../apps/desktop/src/shared/highlight/engine.ts');
const { grammarFor } = await import('../apps/desktop/src/shared/highlight/textmate.ts');
grammarFor('javascript');
const tmReadyMs = performance.now() - tmReady;
const tmStep = (line: string, state: boolean) =>
  highlightLineState(line, 'javascript', state).endsInComment;

// The editor shell touches window/document at load. The javascript mode does not.
GlobalRegistrator.register();
const cmReady = performance.now();
const CodeMirror = (await import('codemirror')).default as CodeMirrorNs;
await import('codemirror/mode/javascript/javascript.js');
const cmMode = CodeMirror.getMode({ indentUnit: 2 }, 'javascript');
const cmReadyMs = performance.now() - cmReady;

const hljsCold = walk(lines, hljsStep);
const hljsWarm = walk(lines, hljsStep);
const tmCold = walk(lines, tmStep);
const tmWarm = walk(lines, tmStep);
const shikiCold = shikiWalk();
const shikiWarm = shikiWalk();
const cmCold = cmWalk(lines, CodeMirror, cmMode);
const cmWarm = cmWalk(lines, CodeMirror, cmMode);

const ms = (n: number) => n.toFixed(0);
const per = (n: number) => (n / colored).toFixed(2);

console.log(
  `yarn-4.12.0.js  ${lines.length} lines, ${colored} colored, ${lines.length - colored} skipped (>${MAX_HIGHLIGHT_LENGTH})`,
);
console.log('');
console.log('| engine | ready ms | cold walk ms | ms/line | warm walk ms |');
console.log('| --- | ---: | ---: | ---: | ---: |');
console.log(
  `| highlight.js 11 | ${ms(hljsReadyMs)} | ${ms(hljsCold)} | ${per(hljsCold)} | ${ms(hljsWarm)} |`,
);
console.log(`| TextMate | ${ms(tmReadyMs)} | ${ms(tmCold)} | ${per(tmCold)} | ${ms(tmWarm)} |`);
console.log(
  `| Shiki | ${ms(shikiReadyMs)} | ${ms(shikiCold)} | ${per(shikiCold)} | ${ms(shikiWarm)} |`,
);
console.log(`| CodeMirror 5 | ${ms(cmReadyMs)} | ${ms(cmCold)} | ${per(cmCold)} | ${ms(cmWarm)} |`);
console.log('');
console.log(
  'ready: load the grammars old Diff registered (highlight.js), the registry (TextMate), the javascript grammar (Shiki), or the javascript mode (CodeMirror).',
);
console.log(
  'TextMate skips lines over 800 characters. highlight.js, Shiki, and CodeMirror still tokenize up to 5000.',
);
console.log('cold walk: first open, comment state carried. warm walk: same lines again.');
console.log(
  'Shiki is one codeToHtml of the whole file (@shikijs/core, JavaScript regex engine, same engine as TextMate) with the javascript grammar only. It carries the real grammar stack. No per-line cache, so warm is a second pass. Each line is capped at 500ms.',
);
console.log('CodeMirror has no per-line cache, so warm is a second tokenize.');
console.log(
  'GitHub Desktop runs that mode in a worker on the first 256KB and paints the diff before tokens return.',
);
if (shikiSink === 0) console.log('Shiki produced no html.');
if (cmSink === 0) console.log('CodeMirror produced no tokens.');
