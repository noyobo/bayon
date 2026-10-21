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
  const words = (text: string) => text.match(/[\p{L}\p{M}\p{N}_$]+|\s+|[^\s]/gu) ?? [];
  const a = words(oldLine);
  const b = words(newLine);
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
  let cells = middleA.length * middleB.length;
  if (cells > WORD_DIFF_MAX_CELLS) return unmarked();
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
  let pendingOld = '';
  let pendingNew = '';
  const refine = () => {
    if (!pendingOld || !pendingNew) {
      push(old, pendingOld, 'removed');
      push(next, pendingNew, 'added');
    } else {
      const left = tokenizeLine(pendingOld);
      const right = tokenizeLine(pendingNew);
      cells += left.length * right.length;
      if (cells > WORD_DIFF_MAX_CELLS) return false;
      for (const step of lcsSteps(left, right)) {
        if (step.a !== null && step.b !== null) {
          sharedContent += contentChars(left[step.a]);
          push(old, left[step.a], 'equal');
          push(next, left[step.a], 'equal');
        } else if (step.a !== null) push(old, left[step.a], 'removed');
        else push(next, right[step.b!], 'added');
      }
    }
    pendingOld = '';
    pendingNew = '';
    return true;
  };
  // Exact identifiers anchor first; only unmatched gaps are split into subwords.
  for (const step of lcsSteps(middleA, middleB)) {
    if (step.a !== null && step.b !== null) {
      if (!refine()) return unmarked();
      const text = middleA[step.a];
      sharedContent += contentChars(text);
      push(old, text, 'equal');
      push(next, text, 'equal');
    } else if (step.a !== null) pendingOld += middleA[step.a];
    else pendingNew += middleB[step.b!];
  }
  if (!refine()) return unmarked();
  push(old, sharedSuffix, 'equal');
  push(next, sharedSuffix, 'equal');
  const shorterContent = Math.min(contentChars(oldLine), contentChars(newLine));
  if (shorterContent === 0 || sharedContent / shorterContent < WORD_DIFF_MIN_COVERAGE)
    return unmarked();
  return { old: mergeFragments(old, 'removed'), new: mergeFragments(next, 'added') };
}

/** Compare a split/join as one token stream, then restore its original line boundaries. */
export function wordDiffLines(
  oldLines: readonly string[],
  newLines: readonly string[],
): { old: WordSegment[][]; new: WordSegment[][] } {
  const project = (segments: WordSegment[], count: number): WordSegment[][] => {
    const lines: WordSegment[][] = Array.from({ length: count }, () => []);
    let line = 0;
    for (const segment of segments) {
      const parts = segment.text.split('\n');
      parts.forEach((text, index) => {
        if (index > 0) line++;
        if (text && lines[line]) lines[line].push({ text, kind: segment.kind });
      });
    }
    return lines;
  };
  const diff = wordDiff(oldLines.join('\n'), newLines.join('\n'));
  return { old: project(diff.old, oldLines.length), new: project(diff.new, newLines.length) };
}
