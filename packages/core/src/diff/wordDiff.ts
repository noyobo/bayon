import { lcsSteps, tokenizeLine } from './pairSides';

export interface WordSegment {
  text: string;
  kind: 'equal' | 'added' | 'removed';
}

export const WORD_DIFF_MAX_CELLS = 500_000;
export const WORD_DIFF_MAX_CHARS = 200_000;
export const WORD_DIFF_MIN_COVERAGE = 0.5;

const contentChars = (text: string) => (text.match(/[\p{L}\p{M}\p{N}_]/gu) ?? []).length;

function mergeFragments(segments: WordSegment[], kind: 'added' | 'removed'): WordSegment[] {
  const out: WordSegment[] = [];
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const mergedKind =
      segment.kind === 'equal' &&
      /^[\s\p{P}\p{S}]{1,2}$/u.test(segment.text) &&
      segments[i - 1]?.kind === kind &&
      segments[i + 1]?.kind === kind
        ? kind
        : segment.kind;
    const last = out.at(-1);
    if (last?.kind === mergedKind) last.text += segment.text;
    else out.push({ text: segment.text, kind: mergedKind });
  }
  return out;
}

/** Preserve line structure; only trustworthy, bounded comparisons add inner paint. */
export function wordDiff(
  oldLine: string,
  newLine: string,
): { old: WordSegment[]; new: WordSegment[] } {
  const unmarked = () => ({
    old: [{ text: oldLine, kind: 'equal' as const }],
    new: [{ text: newLine, kind: 'equal' as const }],
  });
  if (oldLine === newLine || Math.max(oldLine.length, newLine.length) > WORD_DIFF_MAX_CHARS)
    return unmarked();
  const a = tokenizeLine(oldLine);
  const b = tokenizeLine(newLine);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  )
    suffix++;
  const middleA = a.slice(prefix, a.length - suffix);
  const middleB = b.slice(prefix, b.length - suffix);
  if (middleA.length * middleB.length > WORD_DIFF_MAX_CELLS) return unmarked();
  const old: WordSegment[] = [];
  const next: WordSegment[] = [];
  const push = (segments: WordSegment[], text: string, kind: WordSegment['kind']) => {
    if (!text) return;
    const last = segments.at(-1);
    if (last?.kind === kind) last.text += text;
    else segments.push({ text, kind });
  };
  const sharedPrefix = a.slice(0, prefix).join('');
  const sharedSuffix = suffix ? a.slice(-suffix).join('') : '';
  push(old, sharedPrefix, 'equal');
  push(next, sharedPrefix, 'equal');
  let sharedContent = contentChars(sharedPrefix) + contentChars(sharedSuffix);
  for (const step of lcsSteps(middleA, middleB)) {
    if (step.a !== null && step.b !== null) {
      const text = middleA[step.a];
      sharedContent += contentChars(text);
      push(old, text, 'equal');
      push(next, text, 'equal');
    } else if (step.a !== null) push(old, middleA[step.a], 'removed');
    else push(next, middleB[step.b!], 'added');
  }
  push(old, sharedSuffix, 'equal');
  push(next, sharedSuffix, 'equal');
  const shorterContent = Math.min(contentChars(oldLine), contentChars(newLine));
  if (shorterContent === 0 || sharedContent / shorterContent < WORD_DIFF_MIN_COVERAGE)
    return unmarked();
  return { old: mergeFragments(old, 'removed'), new: mergeFragments(next, 'added') };
}
