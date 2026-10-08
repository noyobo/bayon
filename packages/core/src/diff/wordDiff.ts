import { lcsSteps, tokenizeLine } from './pairSides';

export interface WordSegment {
  text: string;
  kind: 'equal' | 'added' | 'removed';
}

export const WORD_DIFF_MAX_CELLS = 500_000;

/**
 * The shorter line must be at least this covered before we paint inside it.
 * Below that, a shared token is an anchor — a "/" between a statement and a
 * comment — and the line wash already shows the change.
 */
export const WORD_DIFF_MIN_COVERAGE = 0.5;

export function wordDiff(
  oldLine: string,
  newLine: string,
): {
  old: WordSegment[];
  new: WordSegment[];
} {
  const a = tokenizeLine(oldLine);
  const b = tokenizeLine(newLine);

  const m = a.length;
  const n = b.length;
  // Past the cap, skip the edit script and mark the whole line changed.
  if (m * n > WORD_DIFF_MAX_CELLS) {
    return {
      old: [{ text: oldLine, kind: 'removed' }],
      new: [{ text: newLine, kind: 'added' }],
    };
  }
  const oldSegs: WordSegment[] = [];
  const newSegs: WordSegment[] = [];
  const push = (arr: WordSegment[], text: string, kind: WordSegment['kind']) => {
    const last = arr[arr.length - 1];
    if (last && last.kind === kind) last.text += text;
    else arr.push({ text, kind });
  };

  let equalChars = 0;
  for (const step of lcsSteps(a, b)) {
    if (step.a !== null && step.b !== null) {
      equalChars += a[step.a].length;
      push(oldSegs, a[step.a], 'equal');
      push(newSegs, b[step.b], 'equal');
    } else if (step.a !== null) {
      push(oldSegs, a[step.a], 'removed');
    } else {
      push(newSegs, b[step.b as number], 'added');
    }
  }

  const shorter = Math.min(oldLine.length, newLine.length);
  const uncovered = equalChars < Math.max(oldLine.length, newLine.length);
  if (uncovered && (shorter === 0 || equalChars / shorter < WORD_DIFF_MIN_COVERAGE)) {
    return {
      old: [{ text: oldLine, kind: 'equal' }],
      new: [{ text: newLine, kind: 'equal' }],
    };
  }

  return { old: oldSegs, new: newSegs };
}
