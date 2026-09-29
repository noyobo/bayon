import { blockCommentOpener, grammarOf } from './language';
import { displayLineContent, MAX_TOKEN_LENGTH } from './measure';
import {
  escapeHtml,
  grammarFor,
  type HtmlMark,
  type RuleStack,
  stackInComment,
  type TmToken,
  tokensToHtml,
} from './textmate';

export interface HighlightedLine {
  html: string;
  endsInComment: boolean;
  tokens?: readonly TmToken[];
}

const CACHE_MAX = 4000;
const highlightCache = new Map<string, HighlightedLine>();
const commentStacks = new Map<string, RuleStack | null>();

const GLUED_TO_WORD = /[\w$/>]$/;
const BLOCK_COMMENT_CLOSERS: Record<string, string> = {
  '/*': '*/',
  '<!--': '-->',
};

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');
}

/** A `/*` glued to a word (`name/*`, JSX text `feature/*`) is not an open comment. */
function openerGluedToCode(html: string): boolean {
  const index = html.lastIndexOf('<span class="hljs-comment">');
  if (index < 0) return false;
  const before = decodeEntities(html.slice(0, index).replace(/<[^>]+>/g, ''));
  return GLUED_TO_WORD.test(before);
}

function commentStack(grammar: string, opener: string): RuleStack | null {
  const cached = commentStacks.get(grammar);
  if (cached !== undefined) return cached;
  const parsed = grammarFor(grammar)?.tokenizeLine(opener, null);
  const stack = parsed && stackInComment(parsed.ruleStack) ? parsed.ruleStack : null;
  commentStacks.set(grammar, stack);
  return stack;
}

export function highlightLineState(
  code: string,
  language: string | null,
  startsInComment = false,
  defer = false,
): HighlightedLine {
  if (!language) {
    return { html: escapeHtml(displayLineContent(code)), endsInComment: false };
  }
  const grammar = grammarOf(language);
  const opener = blockCommentOpener(grammar);
  const continued = startsInComment && opener !== undefined;
  const closer = opener ? BLOCK_COMMENT_CLOSERS[opener] : undefined;
  if (continued && closer && !code.includes(closer)) {
    const shown = displayLineContent(code);
    return {
      html: shown ? `<span class="hljs-comment">${escapeHtml(shown)}</span>` : '',
      endsInComment: true,
    };
  }
  if (code.length > MAX_TOKEN_LENGTH) {
    return { html: escapeHtml(displayLineContent(code)), endsInComment: false };
  }
  const key = `${grammar} ${continued ? 1 : 0} ${code}`;
  const cached = highlightCache.get(key);
  if (cached !== undefined) {
    highlightCache.delete(key);
    highlightCache.set(key, cached);
    return cached;
  }
  // A scroll miss stays plain and uncached, so the settle render still tokenizes it.
  if (defer) {
    return { html: escapeHtml(displayLineContent(code)), endsInComment: false };
  }
  let result: HighlightedLine;
  try {
    const tm = grammarFor(grammar);
    if (!tm) {
      result = { html: escapeHtml(code), endsInComment: false };
    } else {
      const prev = continued && opener ? commentStack(grammar, opener) : null;
      const line = tm.tokenizeLine(code, prev);
      const html = tokensToHtml(code, line.tokens);
      result = {
        html,
        endsInComment:
          opener !== undefined && stackInComment(line.ruleStack) && !openerGluedToCode(html),
        tokens: line.tokens,
      };
    }
  } catch {
    result = { html: escapeHtml(code), endsInComment: false };
  }
  if (highlightCache.size >= CACHE_MAX) {
    highlightCache.delete(highlightCache.keys().next().value as string);
  }
  highlightCache.set(key, result);
  return result;
}

/** Visible slice of a line already tokenized once. A defer miss stays plain and uncached. */
export function highlightWindow(
  code: string,
  language: string | null,
  startsInComment: boolean,
  start: number,
  end: number,
  defer = false,
  mark?: HtmlMark,
): string {
  const shown = displayLineContent(code);
  const from = Math.max(0, start);
  const to = Math.min(shown.length, end);
  const line = highlightLineState(shown, language, startsInComment, defer);
  const marking = !!mark && mark.ranges.length > 0;
  if (from === 0 && to >= shown.length && !marking) return line.html;
  if (!line.tokens) {
    const comment =
      line.html.startsWith('<span class="hljs-comment">') && !line.html.includes('hljs-keyword');
    const tokens: TmToken[] = comment
      ? [{ startIndex: 0, endIndex: shown.length, scopes: ['comment'] }]
      : [];
    return tokensToHtml(shown, tokens, from, to, mark);
  }
  return tokensToHtml(shown, line.tokens, from, to, mark);
}

/** Keep tags that cover `source[start, end)` and copy only that text. */
export function sliceHtml(html: string, start: number, end: number): string {
  if (start <= 0 && end >= Number.MAX_SAFE_INTEGER) return html;
  const open: string[] = [];
  let out = '';
  let text = 0;
  let i = 0;
  let started = false;
  while (i < html.length && text < end) {
    if (html.charCodeAt(i) === 60) {
      const closeAt = html.indexOf('>', i);
      if (closeAt < 0) break;
      const tag = html.slice(i, closeAt + 1);
      i = closeAt + 1;
      if (tag.startsWith('</')) {
        open.pop();
        if (started) out += tag;
      } else {
        open.push(tag);
        if (started) out += tag;
      }
      continue;
    }
    let htmlLen = 1;
    if (html.charCodeAt(i) === 38) {
      const semi = html.indexOf(';', i);
      if (semi > i && semi - i <= 8) htmlLen = semi - i + 1;
    }
    if (text >= start) {
      if (!started) {
        out += open.join('');
        started = true;
      }
      out += html.slice(i, i + htmlLen);
    }
    text += 1;
    i += htmlLen;
  }
  if (started) {
    for (let n = open.length; n > 0; n -= 1) out += '</span>';
  }
  return out;
}

export { escapeHtml };
