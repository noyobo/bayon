import type { DiffLine, FileDiff } from '@bayon/core';
import { type WordSegment, wordDiff } from '@bayon/core';

export type { LinePair } from '@bayon/core';
export { pairHunkLines } from '@bayon/core';

import { cn, Kbd } from '@bayon/design-system';
import {
  COMMENT_STATE_LINE_CAP,
  displayLineContent,
  embeddedDiffLanguages,
  highlightLineState,
  MAX_HIGHLIGHT_LENGTH,
  supportsBlockComments,
} from '@/shared/highlight';

const WRAP_LINE_LIMIT = 3000;

/**
 * Hints for a `Stepper` walking the files of a diff — the `[` / `]` shortcut, or why the button
 * is dead at either end. Shared by the single-file and multi-file toolbars.
 */
export function fileStepHints(index: number, count: number) {
  return {
    prevHint:
      index <= 0 ? (
        'At the first file'
      ) : (
        <span className="flex items-center gap-1">
          Previous file <Kbd>[</Kbd>
        </span>
      ),
    nextHint:
      index >= count - 1 ? (
        'At the last file'
      ) : (
        <span className="flex items-center gap-1">
          Next file <Kbd>]</Kbd>
        </span>
      ),
  };
}

export function wrapUnavailable(diff: FileDiff): boolean {
  let total = 0;
  for (const hunk of diff.hunks) {
    total += hunk.lines.length;
    if (total > WRAP_LINE_LIMIT) return true;
  }
  return false;
}

const commentStates = new WeakMap<DiffLine, boolean>();
const lineLanguages = new WeakMap<DiffLine, string>();
const preparedDiffs = new WeakMap<FileDiff, string | null>();

export const lineLanguage = (line: DiffLine, language: string | null): string | null =>
  lineLanguages.get(line) ?? language;

export function prepareCommentStates(diff: FileDiff, language: string | null): void {
  if (preparedDiffs.get(diff) === language) return;
  preparedDiffs.set(diff, language);
  let total = 0;
  for (const hunk of diff.hunks) total += hunk.lines.length;
  if (total > COMMENT_STATE_LINE_CAP) return;
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) lineLanguages.delete(line);
  }
  const overrides = embeddedDiffLanguages(diff.hunks, language);
  if (overrides) {
    for (const [line, lang] of overrides) lineLanguages.set(line, lang);
  }
  if (!supportsBlockComments(language) && !overrides) return;
  for (const hunk of diff.hunks) {
    let oldState = false;
    let newState = false;
    let previous = language;
    for (const line of hunk.lines) {
      const lang = lineLanguage(line, language);
      if (lang !== previous) {
        oldState = false;
        newState = false;
        previous = lang;
      }
      if (line.kind === 'deletion') {
        commentStates.set(line, oldState);
        oldState = highlightLineState(line.content, lang, oldState).endsInComment;
      } else if (line.kind === 'addition') {
        commentStates.set(line, newState);
        newState = highlightLineState(line.content, lang, newState).endsInComment;
      } else {
        commentStates.set(line, newState);
        const endsNew: boolean = highlightLineState(line.content, lang, newState).endsInComment;
        const endsOld: boolean =
          oldState === newState
            ? endsNew
            : highlightLineState(line.content, lang, oldState).endsInComment;
        newState = endsNew;
        oldState = endsOld;
      }
    }
  }
}

export const startsInComment = (line: DiffLine): boolean => commentStates.get(line) ?? false;

/** Intra-line mark. One pair so Diff and the conflict resolver paint the same wash. */
export const wordMarkClass = {
  old: 'rounded-shape-sm bg-diff-word-del',
  new: 'rounded-shape-sm bg-diff-word-add',
} as const;

/**
 * Highlight one code line. When `useWordDiff` and `other` differ, changed spans take
 * `wordMarkClass`. `paint` is a viewport slice of `text` (Diff only).
 */
export function highlightedLineHtml({
  text,
  other = null,
  language,
  side,
  inComment,
  useWordDiff,
  paint,
}: {
  text: string;
  other?: string | null;
  language: string | null;
  side: 'old' | 'new';
  inComment: boolean;
  useWordDiff: boolean;
  paint?: string;
}): string {
  const source = paint ?? text;
  if (
    useWordDiff &&
    other != null &&
    other !== text &&
    text.length <= MAX_HIGHLIGHT_LENGTH &&
    other.length <= MAX_HIGHLIGHT_LENGTH
  ) {
    const diff = side === 'old' ? wordDiff(text, other) : wordDiff(other, text);
    let segs = side === 'old' ? diff.old : diff.new;
    const shown = displayLineContent(text);
    if (paint && paint !== shown && paint !== text) {
      const start = shown.indexOf(paint);
      if (start >= 0) segs = sliceSegments(segs, start, paint.length);
    }
    return segmentsToHtml(segs, language, wordMarkClass[side], inComment);
  }
  return highlightLineState(source, language, inComment).html;
}

export function segmentsToHtml(
  segments: WordSegment[],
  language: string | null,
  changedClass: string,
  inComment: boolean,
): string {
  let state = inComment;
  return segments
    .map((seg) => {
      const highlighted = highlightLineState(seg.text, language, state);
      state = highlighted.endsInComment;
      if (seg.kind === 'equal') return highlighted.html;
      return `<span class="${changedClass}">${highlighted.html}</span>`;
    })
    .join('');
}

function sliceSegments(segments: WordSegment[], start: number, count: number): WordSegment[] {
  let pos = 0;
  const end = start + count;
  const out: WordSegment[] = [];
  for (const seg of segments) {
    const next = pos + seg.text.length;
    if (next > start && pos < end) {
      out.push({
        text: seg.text.slice(Math.max(0, start - pos), Math.min(seg.text.length, end - pos)),
        kind: seg.kind,
      });
    }
    pos = next;
    if (pos >= end) break;
  }
  return out;
}

export function CodeLine({
  line,
  pair,
  language,
  useWordDiff,
  side,
  wrap,
  commentEpoch = 0,
  paint,
}: {
  line: DiffLine;
  pair?: DiffLine | null;
  language: string | null;
  useWordDiff: boolean;
  side: 'old' | 'new';
  wrap: boolean;
  commentEpoch?: number;
  paint?: string;
}) {
  void commentEpoch;
  const html = highlightedLineHtml({
    text: line.content,
    other: pair?.content,
    language: lineLanguage(line, language),
    side,
    inComment: startsInComment(line),
    useWordDiff: useWordDiff && line.kind !== 'context',
    paint,
  });

  return (
    <span
      className={cn(
        'font-mono text-xs leading-5',
        wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre',
      )}
      dangerouslySetInnerHTML={{ __html: html || ' ' }}
    />
  );
}

export interface SearchRange {
  start: number;
  end: number;
  current: boolean;
}

export type SearchRanges = Map<DiffLine, SearchRange[]>;

export function lineBg(kind: DiffLine['kind']): string {
  if (kind === 'addition') return 'bg-diff-line-add';
  if (kind === 'deletion') return 'bg-diff-line-del';
  return '';
}

/**
 * Changed-line number plate. Context stays bare. A hovered hunk lifts the plate to the hover
 * tint (`--diff-gutter-changed-hover-a`) instead of drawing an edge.
 */
export function gutterBg(kind: DiffLine['kind'], hovered = false): string {
  if (kind !== 'addition' && kind !== 'deletion') return '';
  return hovered
    ? 'bg-diff-gutter-changed-hover'
    : 'bg-diff-gutter-changed hover:bg-diff-gutter-changed-hover group-hover:bg-diff-gutter-changed-hover';
}

/**
 * Split gutter edge facing the code. One width for every row so the rule stays vertically
 * aligned — changed lines take the side color (deletion red / addition green), the rest the
 * subtle gutter border.
 */
export function splitGutterEdge(side: 'old' | 'new', changed = true): string {
  const width =
    side === 'old'
      ? 'border-l-[length:var(--diff-border-size)]'
      : 'border-r-[length:var(--diff-border-size)]';
  const color = changed
    ? side === 'old'
      ? 'border-diff-del-ink'
      : 'border-diff-add-ink'
    : 'border-diff-gutter-border';
  return `${width} ${color}`;
}

/**
 * Inline (single-column) gutter edge facing the code. Same width for every row so the rule
 * stays aligned — deletion red, addition green, context the subtle gutter border.
 */
export function inlineGutterEdge(kind: DiffLine['kind']): string {
  const color =
    kind === 'deletion'
      ? 'border-diff-del-ink'
      : kind === 'addition'
        ? 'border-diff-add-ink'
        : 'border-diff-gutter-border';
  return `border-r-[length:var(--diff-border-size)] ${color}`;
}

/** Marker column reserved in the code's left padding, so `markerBefore` has room to draw. */
export const MARKER_PAD = 'pl-5';

const MARKER_BASE =
  'before:pointer-events-none before:absolute before:left-0 before:top-0 before:w-5 before:select-none before:text-center before:font-mono before:text-xs before:leading-5';

/**
 * `+` / `−` change marker painted as a ::before glyph in the code's left padding. The row
 * already carries the change background, so no extra column is needed — context draws nothing.
 */
export function markerBefore(kind: DiffLine['kind']): string {
  if (kind === 'addition') return `${MARKER_BASE} before:text-diff-add-ink before:content-['+']`;
  if (kind === 'deletion') return `${MARKER_BASE} before:text-diff-del-ink before:content-['−']`;
  return '';
}

export function gutter(no: number | null): string {
  return no === null ? '' : String(no);
}
