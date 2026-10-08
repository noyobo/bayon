import { lcsSteps, tokenizeLine } from './pairSides';

export interface WordSegment {
  text: string;
  kind: 'equal' | 'added' | 'removed';
}

export const WORD_DIFF_MAX_CELLS = 500_000;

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

  for (const step of lcsSteps(a, b)) {
    if (step.a !== null && step.b !== null) {
      push(oldSegs, a[step.a], 'equal');
      push(newSegs, b[step.b], 'equal');
    } else if (step.a !== null) {
      push(oldSegs, a[step.a], 'removed');
    } else {
      push(newSegs, b[step.b as number], 'added');
    }
  }

  return { old: oldSegs, new: newSegs };
}
