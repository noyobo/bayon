import { highlightLineState } from './engine';
import { supportsBlockComments } from './language';
import { COMMENT_STATE_LINE_CAP } from './measure';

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
