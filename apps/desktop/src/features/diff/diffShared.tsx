import type { DiffLine, FileDiff } from '@bayon/core';
import { type WordSegment, wordDiff } from '@bayon/core';

export type { LinePair } from '@bayon/core';
export { pairHunkLines } from '@bayon/core';

import { cn, Kbd } from '@bayon/design-system';
import {
  COMMENT_STATE_LINE_CAP,
  displayLineContent,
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
const preparedDiffs = new WeakMap<FileDiff, string | null>();

export function prepareCommentStates(diff: FileDiff, language: string | null): void {
  if (!supportsBlockComments(language) || preparedDiffs.get(diff) === language) return;
  preparedDiffs.set(diff, language);
  let total = 0;
  for (const hunk of diff.hunks) total += hunk.lines.length;
  if (total > COMMENT_STATE_LINE_CAP) return;
  for (const hunk of diff.hunks) {
    let oldState = false;
    let newState = false;
    for (const line of hunk.lines) {
      if (line.kind === 'deletion') {
        commentStates.set(line, oldState);
        oldState = highlightLineState(line.content, language, oldState).endsInComment;
      } else if (line.kind === 'addition') {
        commentStates.set(line, newState);
        newState = highlightLineState(line.content, language, newState).endsInComment;
      } else {
        commentStates.set(line, newState);
        const endsNew: boolean = highlightLineState(line.content, language, newState).endsInComment;
        const endsOld: boolean =
          oldState === newState
            ? endsNew
            : highlightLineState(line.content, language, oldState).endsInComment;
        newState = endsNew;
        oldState = endsOld;
      }
    }
  }
}

export const startsInComment = (line: DiffLine): boolean => commentStates.get(line) ?? false;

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
  const html = (() => {
    void commentEpoch;
    const source = paint ?? line.content;
    const inComment = startsInComment(line);
    if (
      useWordDiff &&
      pair &&
      line.kind !== 'context' &&
      pair.content !== line.content &&
      line.content.length <= MAX_HIGHLIGHT_LENGTH &&
      pair.content.length <= MAX_HIGHLIGHT_LENGTH
    ) {
      const diff =
        side === 'old'
          ? wordDiff(line.content, pair.content)
          : wordDiff(pair.content, line.content);
      let segs = side === 'old' ? diff.old : diff.new;
      const shown = displayLineContent(line.content);
      if (paint && paint !== shown && paint !== line.content) {
        const start = shown.indexOf(paint);
        if (start >= 0) segs = sliceSegments(segs, start, paint.length);
      }
      return segmentsToHtml(
        segs,
        language,
        side === 'old' ? 'bg-diff-del/40 rounded-sm' : 'bg-diff-add/40 rounded-sm',
        inComment,
      );
    }
    return highlightLineState(source, language, inComment).html;
  })();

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
  if (kind === 'addition') return 'bg-diff-add/15';
  if (kind === 'deletion') return 'bg-diff-del/15';
  return '';
}

/** Changed-line number plate. Context stays bare. */
export function gutterBg(kind: DiffLine['kind']): string {
  if (kind === 'addition' || kind === 'deletion') {
    return 'bg-diff-number hover:bg-diff-number-hover group-hover:bg-diff-number-hover';
  }
  return '';
}

/** Split changed-line number. Deletion keeps a red left edge; addition a green right edge. */
export function splitGutterEdge(side: 'old' | 'new'): string {
  return side === 'old'
    ? 'border-l-[length:var(--diff-border-size)] border-danger'
    : 'border-r-[length:var(--diff-border-size)] border-success';
}

/**
 * Hover mark for a changed-line number plate. No fill. Host must be positioned.
 * Split already paints one edge, so hover only adds the other side.
 */
export function gutterHoverEdges(on: boolean, side?: 'old' | 'new'): string {
  if (!on) return '';
  const edge =
    side === 'old'
      ? 'before:border-r-[length:var(--diff-border-size)]'
      : side === 'new'
        ? 'before:border-l-[length:var(--diff-border-size)]'
        : 'before:border-x-[length:var(--diff-border-size)]';
  return `before:pointer-events-none before:absolute before:inset-0 ${edge} before:border-primary before:content-['']`;
}

export function gutter(no: number | null): string {
  return no === null ? '' : String(no);
}
