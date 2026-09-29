import type { DiffHunk, DiffLine } from '@bayon/core';
import type { EmbedFileSides } from './embed';
import type { HighlightedLine } from './engine';
import { highlightMarkupLine } from './markup';
import { COMMENT_STATE_LINE_CAP } from './measure';
import { grammarFor, stackInComment, type TmToken, tokensToHtml } from './textmate';

const fileCache = new WeakMap<readonly string[], HighlightedLine[] | null>();
const painted = new WeakMap<DiffLine, string>();

const VUE_EXPR = /\{\{|(?:v-[\w:.-]*|[:@][\w:.-]*)\s*=/;

/** Vue single-file text uses the Vue grammar. `.vue` stays `xml` on the per-line path. */
function fileGrammar(language: string | null, lines: readonly string[]): string | null {
  if (language === 'astro') return 'astro';
  if (language === 'svelte') return 'svelte';
  if (language !== 'xml' && language !== 'vue') return null;
  if (language === 'vue') return 'vue';
  const head = lines.slice(0, 80).join('\n');
  if (/<template[\s>]/i.test(head)) return 'vue';
  return null;
}

/**
 * The Vue root grammar leaves `{{ }}` as one derivative token and directive values as strings.
 * Those lines use the markup splice, which paints the expression as JavaScript.
 */
function paintLine(grammar: string, line: string, tokens: readonly TmToken[]): string {
  if (grammar === 'vue' && VUE_EXPR.test(line)) return highlightMarkupLine(line, 'xml');
  return tokensToHtml(line, tokens);
}

/**
 * Tokenize a whole Vue, Astro, or Svelte file and slice by line.
 * Null when this language has no single-file grammar, or the file is too long.
 */
export function highlightFileLines(
  lines: readonly string[],
  language: string | null,
): HighlightedLine[] | null {
  const cached = fileCache.get(lines);
  if (cached !== undefined) return cached;
  const grammar = fileGrammar(language, lines);
  let value: HighlightedLine[] | null = null;
  if (grammar && lines.length <= COMMENT_STATE_LINE_CAP) {
    const tm = grammarFor(grammar);
    if (tm) {
      const out: HighlightedLine[] = [];
      let prev: ReturnType<typeof tm.tokenizeLine>['ruleStack'] | null = null;
      for (const line of lines) {
        const parsed = tm.tokenizeLine(line, prev);
        prev = parsed.ruleStack;
        out.push({
          html: paintLine(grammar, line, parsed.tokens),
          endsInComment: stackInComment(parsed.ruleStack),
        });
      }
      value = out;
    }
  }
  fileCache.set(lines, value);
  return value;
}

export function clearFileLine(line: DiffLine): void {
  painted.delete(line);
}

export function fileLineHtml(line: DiffLine): string | undefined {
  return painted.get(line);
}

function at(rows: HighlightedLine[] | null, lineNo: number | null): string | undefined {
  if (!rows || lineNo == null || lineNo < 1 || lineNo > rows.length) return undefined;
  return rows[lineNo - 1]?.html;
}

/** Remember grammar HTML for template lines. Script and style keep the per-line language. */
export function rememberFileLines(
  hunks: DiffHunk[],
  language: string | null,
  sides: EmbedFileSides | readonly (EmbedFileSides | null)[] | null | undefined,
  lineLanguage: (line: DiffLine) => string | null,
): void {
  if (!sides || !language) return;
  const tables = new Map<readonly string[], HighlightedLine[] | null>();
  const paint = (lines: readonly string[] | null | undefined) => {
    if (!lines) return null;
    const cached = tables.get(lines);
    if (cached !== undefined) return cached;
    const value = highlightFileLines(lines, language);
    tables.set(lines, value);
    return value;
  };
  hunks.forEach((hunk, index) => {
    const side = Array.isArray(sides) ? sides[index] : sides;
    if (!side) return;
    const oldPainted = paint(side.oldLines);
    const newPainted = paint(side.newLines);
    if (!oldPainted && !newPainted) return;
    for (const line of hunk.lines) {
      if (lineLanguage(line) !== language) continue;
      const html =
        line.kind === 'deletion'
          ? at(oldPainted, line.oldLineNo)
          : line.kind === 'addition'
            ? at(newPainted, line.newLineNo)
            : (at(newPainted, line.newLineNo) ?? at(oldPainted, line.oldLineNo));
      if (html) painted.set(line, html);
    }
  });
}
