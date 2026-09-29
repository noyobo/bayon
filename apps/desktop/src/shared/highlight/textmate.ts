import { createHighlighterCoreSync, type HighlighterCore } from '@shikijs/core';
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';
import { logger } from '@/core/logger';
import { grammars } from './registry';
import { classFor } from './scopes';

interface ScopeList {
  getScopeNames(): string[];
}

/** Rule stack carried from one line to the next. Runtime object is textmate's StateStackImpl. */
export interface RuleStack {
  contentNameScopesList?: ScopeList | null;
}

interface TmToken {
  startIndex: number;
  endIndex: number;
  scopes: string[];
}

interface TmLine {
  tokens: TmToken[];
  ruleStack: RuleStack;
}

interface TmGrammar {
  tokenizeLine(line: string, prev: RuleStack | null): TmLine;
}

const theme = {
  name: 'bayon',
  type: 'dark' as const,
  colors: { 'editor.foreground': '#CCCCCC', 'editor.background': '#111111' },
  tokenColors: [],
};

let core: HighlighterCore | null = null;

function highlighter(): HighlighterCore {
  if (!core) {
    const t0 = performance.now();
    core = createHighlighterCoreSync({
      themes: [theme],
      langs: grammars,
      engine: createJavaScriptRegexEngine(),
    });
    void logger.perf('highlight.ready', {
      ms: Math.round(performance.now() - t0),
      langs: grammars.length,
    });
  }
  return core;
}

export function grammarFor(id: string): TmGrammar | null {
  try {
    return highlighter().getInternalContext().getLanguage(id) as unknown as TmGrammar;
  } catch {
    return null;
  }
}

export function stackInComment(stack: RuleStack | null | undefined): boolean {
  const names = stack?.contentNameScopesList?.getScopeNames() ?? [];
  return names.some((scope) => scope.split('.').includes('comment'));
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export interface HtmlMark {
  className: string;
  ranges: readonly { start: number; end: number }[];
}

function markedAt(mark: HtmlMark | undefined, index: number): boolean {
  if (!mark) return false;
  for (const range of mark.ranges) {
    if (index >= range.start && index < range.end) return true;
  }
  return false;
}

/**
 * HTML for `line[start, end)`. Tokens come from one tokenize of the whole line.
 * `mark` wraps changed characters without tokenizing again.
 */
export function tokensToHtml(
  line: string,
  tokens: readonly TmToken[],
  start = 0,
  end = line.length,
  mark?: HtmlMark,
): string {
  let html = '';
  const stop = Math.min(end, line.length);
  const from = Math.max(0, start);
  let index = from;
  while (index < stop) {
    let tokenClass: string | null = null;
    for (const token of tokens) {
      if (index >= token.startIndex && index < token.endIndex) {
        tokenClass = classFor(token.scopes);
        break;
      }
    }
    const marked = markedAt(mark, index);
    let next = index + 1;
    while (next < stop && markedAt(mark, next) === marked) {
      let nextClass: string | null = null;
      for (const token of tokens) {
        if (next >= token.startIndex && next < token.endIndex) {
          nextClass = classFor(token.scopes);
          break;
        }
      }
      if (nextClass !== tokenClass) break;
      next += 1;
    }
    const text = escapeHtml(line.slice(index, next));
    const body = tokenClass ? `<span class="${tokenClass}">${text}</span>` : text;
    html += marked && mark ? `<span class="${mark.className}">${body}</span>` : body;
    index = next;
  }
  return html;
}

export type { TmToken };
