import { escapeHtml, highlightLineState } from './engine';
import { grammarOf } from './language';

const MARKUP_EXPR = /\{\{([\s\S]*?)\}\}|((?:v-[\w:.-]*|[:@][\w:.-]*)\s*=\s*)(["'])([\s\S]*?)\3/g;

/**
 * Markup line with Vue-style expressions painted as JavaScript.
 * `{{ }}` and the values of `v-` / `:` / `@` attributes. Other languages stay one grammar.
 */
export function highlightMarkupLine(
  code: string,
  language: string | null,
  startsInComment = false,
  defer = false,
): string {
  if (!language || grammarOf(language) !== 'xml' || (!code.includes('{') && !code.includes('='))) {
    return highlightLineState(code, language, startsInComment, defer).html;
  }
  MARKUP_EXPR.lastIndex = 0;
  if (!MARKUP_EXPR.test(code)) {
    return highlightLineState(code, language, startsInComment, defer).html;
  }
  MARKUP_EXPR.lastIndex = 0;
  let html = '';
  let last = 0;
  let comment = startsInComment;
  for (const match of code.matchAll(MARKUP_EXPR)) {
    const index = match.index ?? 0;
    const before = code.slice(last, index);
    if (before) {
      const part = highlightLineState(before, language, comment, defer);
      html += part.html;
      comment = part.endsInComment;
    }
    if (match[1] != null) {
      const expr = highlightLineState(match[1], 'javascript', false, defer).html;
      html += `${escapeHtml('{{')}${expr}${escapeHtml('}}')}`;
    } else {
      const prefix = `${match[2] ?? ''}${match[3] ?? ''}`;
      const expr = match[4] ?? '';
      const quote = match[3] ?? '';
      const pre = highlightLineState(prefix, language, comment, defer);
      html += pre.html;
      comment = pre.endsInComment;
      html += highlightLineState(expr, 'javascript', false, defer).html;
      html += highlightLineState(quote, language, false, defer).html;
    }
    last = index + match[0].length;
  }
  const rest = code.slice(last);
  if (rest) html += highlightLineState(rest, language, comment, defer).html;
  return html;
}

export function highlightLine(code: string, language: string | null, defer = false): string {
  return highlightMarkupLine(code, language, false, defer);
}
