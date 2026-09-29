import type { DiffHunk, DiffLine } from '@bayon/core';
import { hasEmbeddedLanguages } from './language';
import { COMMENT_STATE_LINE_CAP } from './measure';

const FRONTMATTER_LANGUAGES: Record<string, string> = { astro: 'typescript' };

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
