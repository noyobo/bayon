import type { DiffHunk, DiffLine } from '@bayon/core';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import cmake from 'highlight.js/lib/languages/cmake';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import less from 'highlight.js/lib/languages/less';
import makefile from 'highlight.js/lib/languages/makefile';
import markdown from 'highlight.js/lib/languages/markdown';
import php from 'highlight.js/lib/languages/php';
import properties from 'highlight.js/lib/languages/properties';
import python from 'highlight.js/lib/languages/python';
import ruby from 'highlight.js/lib/languages/ruby';
import rust from 'highlight.js/lib/languages/rust';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('python', python);
hljs.registerLanguage('go', go);
hljs.registerLanguage('java', java);
hljs.registerLanguage('csharp', csharp);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('css', css);
hljs.registerLanguage('less', less);
hljs.registerLanguage('scss', scss);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('json', json);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('ruby', ruby);
hljs.registerLanguage('php', php);
hljs.registerLanguage('kotlin', kotlin);
hljs.registerLanguage('swift', swift);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('properties', properties);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('makefile', makefile);
hljs.registerLanguage('cmake', cmake);

/** Exact file basenames (lowercased), including leading-dot names. */
const BASENAME_TO_LANG: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  'cmakelists.txt': 'cmake',
  '.gitignore': 'properties',
  '.gitattributes': 'properties',
  '.editorconfig': 'properties',
};

const EXT_TO_LANG: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  rs: 'rust',
  py: 'python',
  pyi: 'python',
  go: 'go',
  java: 'java',
  cs: 'csharp',
  c: 'cpp',
  h: 'cpp',
  cc: 'cpp',
  cpp: 'cpp',
  hpp: 'cpp',
  hh: 'cpp',
  hxx: 'cpp',
  cxx: 'cpp',
  ino: 'cpp',
  css: 'css',
  less: 'less',
  scss: 'scss',
  html: 'xml',
  htm: 'xml',
  svg: 'xml',
  xml: 'xml',
  vue: 'xml',
  svelte: 'xml',
  astro: 'astro',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'bash',
  zsh: 'bash',
  bash: 'bash',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  sql: 'sql',
  rb: 'ruby',
  php: 'php',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  ini: 'ini',
  cfg: 'ini',
  conf: 'ini',
  toml: 'ini',
  properties: 'properties',
  cmake: 'cmake',
};

const FRONTMATTER_LANGUAGES: Record<string, string> = { astro: 'typescript' };
const MARKUP_GRAMMARS: Record<string, string> = { astro: 'xml' };

function grammarOf(language: string): string {
  return MARKUP_GRAMMARS[language] ?? language;
}

const FENCE = '---';
const SCRIPT_OPEN = /^\s*<script\b([^>]*)>/i;
const SCRIPT_CLOSE = /<\/script\s*>/i;
const SCRIPT_CLOSE_LINE = /^\s*<\/script\s*>/i;
const STYLE_OPEN = /^\s*<style\b([^>]*)>/i;
const STYLE_CLOSE = /<\/style\s*>/i;
const STYLE_CLOSE_LINE = /^\s*<\/style\s*>/i;
const LANG_ATTR = /\blang\s*=\s*["']?([\w-]+)/i;

interface Region {
  language: string;
  close: RegExp;
}

function scriptLanguage(attrs: string, language: string): string {
  if (language === 'astro') return 'typescript';
  const lang = LANG_ATTR.exec(attrs)?.[1]?.toLowerCase();
  return lang === 'ts' || lang === 'tsx' || lang === 'typescript' ? 'typescript' : 'javascript';
}

function styleLanguage(attrs: string): string {
  const lang = LANG_ATTR.exec(attrs)?.[1]?.toLowerCase();
  return lang === 'scss' || lang === 'less' ? lang : 'css';
}

function openedRegion(content: string, language: string): Region | null {
  const script = SCRIPT_OPEN.exec(content);
  if (script && !SCRIPT_CLOSE.test(content)) {
    return { language: scriptLanguage(script[1], language), close: SCRIPT_CLOSE_LINE };
  }
  const style = STYLE_OPEN.exec(content);
  if (style && !STYLE_CLOSE.test(content)) {
    return { language: styleLanguage(style[1]), close: STYLE_CLOSE_LINE };
  }
  return null;
}

function closedRegionLanguage(content: string, language: string): string | null {
  if (SCRIPT_CLOSE_LINE.test(content)) return scriptLanguage('', language);
  if (STYLE_CLOSE_LINE.test(content)) return 'css';
  return null;
}

function hasEmbeddedLanguages(language: string | null): language is string {
  return language !== null && grammarOf(language) === 'xml';
}

interface EmbedWalk<T> {
  mode: 'unknown' | 'front' | 'body' | 'region';
  region: Region | null;
  pending: T[];
}

function newEmbedWalk<T>(): EmbedWalk<T> {
  return { mode: 'unknown', region: null, pending: [] };
}

function embedStep<T>(
  walk: EmbedWalk<T>,
  lineNo: number | null,
  content: string,
  item: T,
  language: string,
  mark: (item: T, lang: string) => void,
): void {
  const frontmatter = FRONTMATTER_LANGUAGES[language];
  const isFence = frontmatter !== undefined && content.trim() === FENCE;
  if (lineNo === 1) {
    walk.pending = [];
    walk.region = null;
    if (isFence) {
      walk.mode = 'front';
      return;
    }
    walk.mode = 'body';
  }
  if (walk.mode === 'front') {
    if (isFence) walk.mode = 'body';
    else if (frontmatter) mark(item, frontmatter);
    return;
  }
  if (walk.mode === 'region' && walk.region) {
    if (walk.region.close.test(content)) {
      walk.mode = 'body';
      walk.region = null;
    } else {
      mark(item, walk.region.language);
    }
    return;
  }
  const opened = openedRegion(content, language);
  if (opened) {
    walk.mode = 'region';
    walk.region = opened;
    walk.pending = [];
    return;
  }
  if (walk.mode !== 'unknown') return;
  const closed = isFence ? frontmatter : closedRegionLanguage(content, language);
  if (closed === null || closed === undefined) {
    walk.pending.push(item);
    return;
  }
  for (const pending of walk.pending) mark(pending, closed);
  walk.pending = [];
  walk.mode = 'body';
}

/** Per-line language for a whole file. Null when the file has no embedded blocks. */
export function embeddedLanguages(lines: string[], language: string | null): string[] | null {
  if (!hasEmbeddedLanguages(language)) return null;
  const result = lines.map(() => language);
  const walk = newEmbedWalk<number>();
  lines.forEach((content, index) => {
    embedStep(walk, index + 1, content, index, language, (i, lang) => {
      result[i] = lang;
    });
  });
  return result;
}

/** Full-file lines for one side. Line numbers in the diff are 1-based indexes into these. */
export interface EmbedFileSides {
  oldLines?: readonly string[] | null;
  newLines?: readonly string[] | null;
}

function hunkAbuts(prev: DiffHunk, next: DiffHunk, side: 'old' | 'new'): boolean {
  if (side === 'old') {
    if (prev.oldLines === 0 || next.oldLines === 0) return false;
    return next.oldStart === prev.oldStart + prev.oldLines;
  }
  if (prev.newLines === 0 || next.newLines === 0) return false;
  return next.newStart === prev.newStart + prev.newLines;
}

function langAt(langs: readonly string[] | null, lineNo: number | null): string | undefined {
  if (!langs || lineNo == null || lineNo < 1 || lineNo > langs.length) return undefined;
  return langs[lineNo - 1];
}

function opinionFor(
  line: DiffLine,
  oldLangs: readonly string[] | null,
  newLangs: readonly string[] | null,
): string | undefined {
  if (line.kind === 'deletion') return langAt(oldLangs, line.oldLineNo);
  if (line.kind === 'addition') return langAt(newLangs, line.newLineNo);
  return langAt(newLangs, line.newLineNo) ?? langAt(oldLangs, line.oldLineNo);
}

function applyFileLanguages(
  hunks: DiffHunk[],
  language: string,
  sides: EmbedFileSides | readonly (EmbedFileSides | null)[] | null | undefined,
  marked: Map<DiffLine, string>,
): void {
  if (!sides) return;
  const tables = new Map<readonly string[], readonly string[] | null>();
  const table = (lines: readonly string[] | null | undefined) => {
    if (!lines) return null;
    const cached = tables.get(lines);
    if (cached !== undefined) return cached;
    const value =
      lines.length > COMMENT_STATE_LINE_CAP ? null : embeddedLanguages(lines as string[], language);
    tables.set(lines, value);
    return value;
  };
  hunks.forEach((hunk, index) => {
    const side = Array.isArray(sides) ? sides[index] : sides;
    if (!side) return;
    const oldLangs = table(side.oldLines);
    const newLangs = table(side.newLines);
    if (!oldLangs && !newLangs) return;
    for (const line of hunk.lines) {
      const opinion = opinionFor(line, oldLangs, newLangs);
      if (opinion === undefined) continue;
      if (opinion === language) marked.delete(line);
      else marked.set(line, opinion);
    }
  });
}

/** Lines inside a diff hunk whose grammar differs from the file. Null when nothing embeds. */
export function embeddedDiffLanguages(
  hunks: DiffHunk[],
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
): Map<DiffLine, string> | null {
  if (!hasEmbeddedLanguages(language)) return null;
  const marked = new Map<DiffLine, string>();
  const mark = (line: DiffLine, lang: string) => marked.set(line, lang);
  let oldWalk = newEmbedWalk<DiffLine>();
  let newWalk = newEmbedWalk<DiffLine>();
  let prev: DiffHunk | null = null;
  for (const hunk of hunks) {
    if (prev) {
      if (!hunkAbuts(prev, hunk, 'old')) oldWalk = newEmbedWalk();
      if (!hunkAbuts(prev, hunk, 'new')) newWalk = newEmbedWalk();
    }
    for (const line of hunk.lines) {
      if (line.kind !== 'addition') {
        embedStep(oldWalk, line.oldLineNo, line.content, line, language, mark);
      }
      if (line.kind !== 'deletion') {
        embedStep(newWalk, line.newLineNo, line.content, line, language, mark);
      }
    }
    prev = hunk;
  }
  applyFileLanguages(hunks, language, sides, marked);
  return marked;
}

function fileName(path: string): string {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return (slash >= 0 ? path.slice(slash + 1) : path).toLowerCase();
}

export function languageOf(path: string): string | null {
  const name = fileName(path);
  const byName = BASENAME_TO_LANG[name];
  if (byName) return byName;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return null;
  return EXT_TO_LANG[name.slice(dot + 1)] ?? null;
}

export const MAX_HIGHLIGHT_LENGTH = 5000;

/** Syntect classifies this prefix. The rest of a long line stays plain. */
export const HIGHLIGHT_PARSE_CHARS = 240;

/** Character window the prefix job already covers. A wider window is a slice. */
export const PREFIX_CHAR_WINDOW = { from: 0, to: HIGHLIGHT_PARSE_CHARS };

export function highlightParseText(text: string): string {
  return text.length > HIGHLIGHT_PARSE_CHARS ? text.slice(0, HIGHLIGHT_PARSE_CHARS) : text;
}

export interface DesktopHighlightLine {
  key: object;
  text: string;
  language: string | null;
  kind: string;
}

export interface SliceRequest {
  index: number;
  text: string;
  from: number;
  fresh: true;
}

/**
 * Visible columns past the prefix that still need a fresh parse.
 * Columns inside the prefix belong to the prefix job, even when it has not finished.
 */
export function sliceClassifyRequest(
  lines: readonly { text: string }[],
  visible: readonly number[],
  window: { from: number; to: number },
  uncovered: (index: number, from: number, to: number) => { start: number; end: number } | null,
): SliceRequest[] {
  const start = Math.max(window.from, HIGHLIGHT_PARSE_CHARS);
  if (start >= window.to) return [];
  const out: SliceRequest[] = [];
  for (const index of visible) {
    const line = lines[index];
    if (!line) continue;
    const shown = displayLineContent(line.text);
    const end = Math.min(window.to, shown.length);
    const miss = uncovered(index, start, end);
    if (!miss) continue;
    const text = shown.slice(miss.start, miss.end);
    if (!text) continue;
    out.push({ index, text, from: miss.start, fresh: true });
  }
  return out;
}

export function displayLineContent(content: string): string {
  return content.length > MAX_HIGHLIGHT_LENGTH ? content.slice(0, MAX_HIGHLIGHT_LENGTH) : content;
}

/** Mono cell width used to window long lines to the visible viewport (WebKit). */
export const MONO_CHAR_W = 7.3;

export function windowedLineSpan(
  content: string,
  scrollX: number,
  viewportW: number,
  charW = MONO_CHAR_W,
): { start: number; end: number; text: string } {
  const shown = displayLineContent(content);
  const width = viewportW > 0 ? viewportW : 960;
  const start = Math.max(0, Math.floor(Math.max(0, scrollX) / charW));
  const count = Math.ceil(width / charW) + 4;
  const end = Math.min(shown.length, start + count);
  const text = start === 0 && end >= shown.length ? shown : shown.slice(start, end);
  return { start, end, text };
}

export function windowedLineContent(
  content: string,
  scrollX: number,
  viewportW: number,
  charW = MONO_CHAR_W,
): string {
  return windowedLineSpan(content, scrollX, viewportW, charW).text;
}

export interface HighlightRun {
  start: number;
  end: number;
  className: string;
}

/** True in the built app. Tests and the browser demo stay on highlight.js. */
export function isDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const lineRuns = new WeakMap<object, readonly HighlightRun[]>();
const lineCover = new WeakMap<object, { start: number; end: number }[]>();

function addCover(key: object, start: number, end: number) {
  if (end <= start) return;
  const covers = lineCover.get(key) ?? [];
  covers.push({ start, end });
  covers.sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const span of covers) {
    const last = merged[merged.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ start: span.start, end: span.end });
  }
  lineCover.set(key, merged);
}

/** The part of [start, end) that has not been classified yet. */
export function uncoveredSpan(
  key: object,
  start: number,
  end: number,
): { start: number; end: number } | null {
  if (end <= start) return null;
  let cursor = start;
  for (const span of lineCover.get(key) ?? []) {
    if (span.end <= cursor) continue;
    if (span.start > cursor) return { start: cursor, end };
    cursor = span.end;
    if (cursor >= end) return null;
  }
  return cursor >= end ? null : { start: cursor, end };
}

export function rememberLineRuns(
  keys: readonly object[],
  runs: readonly (readonly HighlightRun[])[],
  span?: { froms: readonly number[]; widths: readonly number[] },
): void {
  keys.forEach((key, index) => {
    const row = runs[index];
    if (!row) return;
    const from = span?.froms[index] ?? 0;
    const last = row.at(-1);
    const width = span?.widths[index] ?? last?.end ?? 0;
    const shifted =
      from === 0
        ? row
        : row.map((run) => ({
            start: run.start + from,
            end: run.end + from,
            className: run.className,
          }));
    const end = from + width;
    const kept = (lineRuns.get(key) ?? []).filter((run) => run.end <= from || run.start >= end);
    const merged = kept.concat(shifted).sort((a, b) => a.start - b.start || a.end - b.end);
    lineRuns.set(key, merged);
    addCover(key, from, end);
  });
}

export function runsFor(key: object): readonly HighlightRun[] | undefined {
  return lineRuns.get(key);
}

function markedAt(ranges: readonly { start: number; end: number }[], index: number): boolean {
  for (const range of ranges) {
    if (index >= range.start && index < range.end) return true;
  }
  return false;
}

/**
 * HTML for `line[start, end)` from runs classified once.
 * A missing run list is plain text. `mark` wraps changed characters.
 */
export function htmlFromRuns(
  line: string,
  runs: readonly HighlightRun[] | undefined,
  start: number,
  end: number,
  mark?: { className: string; ranges: readonly { start: number; end: number }[] },
): string {
  const shown = displayLineContent(line);
  const from = Math.max(0, start);
  const to = Math.min(shown.length, end);
  const paint = (lo: number, hi: number, className: string | null) => {
    let html = '';
    let index = lo;
    while (index < hi) {
      const marked = !!mark && markedAt(mark.ranges, index);
      let next = index + 1;
      while (next < hi && (!!mark && markedAt(mark.ranges, next)) === marked) next += 1;
      const text = escapeHtml(shown.slice(index, next));
      const body = className ? `<span class="${className}">${text}</span>` : text;
      html += marked && mark ? `<span class="${mark.className}">${body}</span>` : body;
      index = next;
    }
    return html;
  };
  if (!runs) return paint(from, to, null);
  let html = '';
  let cursor = from;
  for (const run of runs) {
    if (run.end <= cursor) continue;
    if (run.start >= to) break;
    if (run.start > cursor) {
      const gap = Math.min(run.start, to);
      html += paint(cursor, gap, null);
      cursor = gap;
    }
    const lo = Math.max(run.start, cursor);
    const hi = Math.min(run.end, to);
    if (hi > lo) {
      html += paint(lo, hi, run.className);
      cursor = hi;
    }
  }
  if (cursor < to) html += paint(cursor, to, null);
  return html;
}

const CACHE_MAX = 4000;

const BLOCK_COMMENT_OPENERS: Record<string, string> = {
  typescript: '/*',
  javascript: '/*',
  rust: '/*',
  go: '/*',
  java: '/*',
  csharp: '/*',
  cpp: '/*',
  css: '/*',
  less: '/*',
  scss: '/*',
  kotlin: '/*',
  swift: '/*',
  php: '/*',
  sql: '/*',
  xml: '<!--',
};

export function supportsBlockComments(language: string | null): boolean {
  return language !== null && grammarOf(language) in BLOCK_COMMENT_OPENERS;
}

export interface HighlightedLine {
  html: string;
  endsInComment: boolean;
}

interface ModeChain {
  scope?: string;
  className?: string;
  endRe?: RegExp;
  parent?: ModeChain;
}

const GLUED_TO_WORD = /[\w$/>]$/;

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

const highlightCache = new Map<string, HighlightedLine>();

export function highlightLineState(
  code: string,
  language: string | null,
  startsInComment = false,
): HighlightedLine {
  if (!language || code.length > MAX_HIGHLIGHT_LENGTH) {
    return { html: escapeHtml(displayLineContent(code)), endsInComment: false };
  }
  const grammar = grammarOf(language);
  const opener = BLOCK_COMMENT_OPENERS[grammar];
  const continued = startsInComment && opener !== undefined;
  const key = `${grammar} ${continued ? 1 : 0} ${code}`;
  const cached = highlightCache.get(key);
  if (cached !== undefined) {
    highlightCache.delete(key);
    highlightCache.set(key, cached);
    return cached;
  }
  let result: HighlightedLine;
  try {
    const out = hljs.highlight(continued ? opener + code : code, {
      language: grammar,
      ignoreIllegals: true,
    });
    let html = out.value;
    if (continued) {
      const escapedOpener = opener.replace(/</g, '&lt;');
      const index = html.indexOf(escapedOpener);
      if (index >= 0) html = html.slice(0, index) + html.slice(index + escapedOpener.length);
    }
    result = {
      html,
      endsInComment:
        opener !== undefined && endsInBlockComment(out._top) && !openerGluedToCode(out.value),
    };
  } catch {
    result = { html: escapeHtml(code), endsInComment: false };
  }
  if (highlightCache.size >= CACHE_MAX) {
    highlightCache.delete(highlightCache.keys().next().value as string);
  }
  highlightCache.set(key, result);
  return result;
}

const MARKUP_EXPR = /\{\{([\s\S]*?)\}\}|((?:v-[\w:.-]*|[:@][\w:.-]*)\s*=\s*)(["'])([\s\S]*?)\3/g;

/**
 * Markup line with Vue-style expressions painted as JavaScript.
 * `{{ }}` and the values of `v-` / `:` / `@` attributes. Other languages stay one grammar.
 */
export function highlightMarkupLine(
  code: string,
  language: string | null,
  startsInComment = false,
): string {
  if (!language || grammarOf(language) !== 'xml' || (!code.includes('{') && !code.includes('='))) {
    return highlightLineState(code, language, startsInComment).html;
  }
  MARKUP_EXPR.lastIndex = 0;
  if (!MARKUP_EXPR.test(code)) return highlightLineState(code, language, startsInComment).html;
  MARKUP_EXPR.lastIndex = 0;
  let html = '';
  let last = 0;
  let comment = startsInComment;
  for (const match of code.matchAll(MARKUP_EXPR)) {
    const index = match.index ?? 0;
    const before = code.slice(last, index);
    if (before) {
      const part = highlightLineState(before, language, comment);
      html += part.html;
      comment = part.endsInComment;
    }
    if (match[1] != null) {
      const expr = highlightLineState(match[1], 'javascript').html;
      html += `${escapeHtml('{{')}${expr}${escapeHtml('}}')}`;
    } else {
      const prefix = `${match[2] ?? ''}${match[3] ?? ''}`;
      const expr = match[4] ?? '';
      const quote = match[3] ?? '';
      const pre = highlightLineState(prefix, language, comment);
      html += pre.html;
      comment = pre.endsInComment;
      html += highlightLineState(expr, 'javascript').html;
      html += highlightLineState(quote, language).html;
    }
    last = index + match[0].length;
  }
  const rest = code.slice(last);
  if (rest) html += highlightLineState(rest, language, comment).html;
  return html;
}

export function highlightLine(code: string, language: string | null): string {
  return highlightMarkupLine(code, language);
}

export const COMMENT_STATE_LINE_CAP = 8000;

/**
 * Start-of-line block-comment state for a contiguous run of lines. An empty result
 * means "nobody starts in a comment" — the language has no block comments, or the run
 * is too long to walk. Read it as `states[i] ?? false`.
 */
export function commentStates(lines: string[], language: string | null): boolean[] {
  if (!supportsBlockComments(language) || lines.length > COMMENT_STATE_LINE_CAP) return [];
  const out: boolean[] = [];
  let state = false;
  for (const line of lines) {
    out.push(state);
    state = highlightLineState(line, language, state).endsInComment;
  }
  return out;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
