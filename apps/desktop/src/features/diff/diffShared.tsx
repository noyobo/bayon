import type { DiffLine, FileDiff } from '@bayon/core';
import { type WordSegment, wordDiff } from '@bayon/core';

export type { LinePair } from '@bayon/core';
export { pairHunkLines } from '@bayon/core';

import { cn, Kbd } from '@bayon/design-system';
import {
  COMMENT_STATE_LINE_CAP,
  type DesktopHighlightLine,
  displayLineContent,
  type EmbedFileSides,
  embeddedDiffLanguages,
  HIGHLIGHT_PARSE_CHARS,
  type HighlightRun,
  highlightLineState,
  highlightMarkupLine,
  htmlFromRuns,
  isDesktop,
  MAX_HIGHLIGHT_LENGTH,
  runsFor,
  supportsBlockComments,
} from '@/shared/highlight';

export type { EmbedFileSides };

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
const preparedDiffs = new WeakMap<FileDiff, string>();

export const lineLanguage = (line: DiffLine, language: string | null): string | null =>
  lineLanguages.get(line) ?? language;

function isEmbedList(
  sides: EmbedFileSides | readonly (EmbedFileSides | null)[],
): sides is readonly (EmbedFileSides | null)[] {
  return Array.isArray(sides);
}

function stampSide(side: EmbedFileSides | null): string {
  if (!side) return '-';
  const oldLines = side.oldLines;
  const newLines = side.newLines;
  return [
    oldLines?.length ?? '-',
    newLines?.length ?? '-',
    oldLines?.[0] ?? '',
    oldLines?.[oldLines.length - 1] ?? '',
    newLines?.[0] ?? '',
    newLines?.[newLines.length - 1] ?? '',
  ].join(':');
}

export function embedStamp(
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
): string {
  const body = !sides
    ? ''
    : isEmbedList(sides)
      ? sides.map((side) => stampSide(side)).join('|')
      : stampSide(sides);
  return `${language ?? ''}\0${body}`;
}

/** New-side file text for a commit diff. Null until the text has loaded. */
export function commitEmbedSides(lines: readonly string[] | null): EmbedFileSides | null {
  if (!lines) return null;
  return { newLines: lines };
}

/**
 * Working-copy sides. Unstaged old text is the index; staged old text is HEAD,
 * which this does not have. Mixed hunks get one pair each.
 */
export function workingCopyEmbedSides(
  origin: ReadonlyArray<{ staged: boolean }> | null,
  unstagedLines: readonly string[] | null,
  stagedLines: readonly string[] | null,
): EmbedFileSides | EmbedFileSides[] | null {
  if (!unstagedLines && !stagedLines) return null;
  if (!origin) return { oldLines: stagedLines, newLines: unstagedLines ?? stagedLines };
  return origin.map((item) =>
    item.staged
      ? { oldLines: null, newLines: stagedLines }
      : { oldLines: stagedLines, newLines: unstagedLines },
  );
}

function assignLineLanguages(
  diff: FileDiff,
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
): boolean {
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) lineLanguages.delete(line);
  }
  const overrides = embeddedDiffLanguages(diff.hunks, language, sides);
  if (!overrides) return false;
  for (const [line, lang] of overrides) lineLanguages.set(line, lang);
  return true;
}

/** Full lines in paint order. The desktop classify module clips and slices them. */
export function diffHighlightLines(
  diff: FileDiff,
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
): DesktopHighlightLine[] {
  assignLineLanguages(diff, language, sides);
  const lines: DesktopHighlightLine[] = [];
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) {
      lines.push({
        key: line,
        text: line.content,
        language: lineLanguage(line, language),
        kind: line.kind,
      });
    }
  }
  return lines;
}

export function prepareCommentStates(
  diff: FileDiff,
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
): boolean {
  const stamp = embedStamp(language, sides);
  if (preparedDiffs.get(diff) === stamp) return false;
  preparedDiffs.set(diff, stamp);
  let total = 0;
  for (const hunk of diff.hunks) total += hunk.lines.length;
  if (total > COMMENT_STATE_LINE_CAP) return true;
  const overrides = assignLineLanguages(diff, language, sides);
  if (!supportsBlockComments(language) && !overrides) return true;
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
  return true;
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
 * The desktop app paints from syntect runs and does not tokenize here.
 */
export function highlightedLineHtml({
  text,
  other = null,
  language,
  side,
  inComment,
  useWordDiff,
  paint,
  paintRange,
  wordSpan,
  line,
  runs,
}: {
  text: string;
  other?: string | null;
  language: string | null;
  side: 'old' | 'new';
  inComment: boolean;
  useWordDiff: boolean;
  paint?: string;
  paintRange?: { start: number; end: number };
  /** When set, word diff compares only this prefix. Ranges stay in full-line coordinates. */
  wordSpan?: number;
  line?: DiffLine;
  runs?: readonly HighlightRun[] | null;
}): string {
  if (isDesktop()) {
    return desktopLineHtml({
      text,
      other,
      language,
      side,
      useWordDiff,
      paintRange,
      wordSpan,
      line,
      runs,
    });
  }
  const source = paint ?? text;
  const wholeMarkup =
    (language === 'xml' || language === 'astro') &&
    (source.includes('{{') || /(?:v-[\w:.-]*|[:@][\w:.-]*)\s*=/.test(source));
  if (
    useWordDiff &&
    !wholeMarkup &&
    other != null &&
    other !== text &&
    text.length <= MAX_HIGHLIGHT_LENGTH &&
    other.length <= MAX_HIGHLIGHT_LENGTH
  ) {
    const diff = side === 'old' ? wordDiff(text, other) : wordDiff(other, text);
    let segs = side === 'old' ? diff.old : diff.new;
    const shown = displayLineContent(text);
    // Slice by the window, not indexOf(paint). An empty paint (the window has
    // moved past a short line) is falsy, and indexOf would keep the whole line
    // pinned at the left edge.
    if (paintRange && (paintRange.start > 0 || paintRange.end < shown.length)) {
      const start = Math.min(shown.length, Math.max(0, paintRange.start));
      const end = Math.min(shown.length, Math.max(start, paintRange.end));
      segs = sliceSegments(segs, start, end - start);
    }
    return segmentsToHtml(segs, language, wordMarkClass[side], inComment);
  }
  return highlightMarkupLine(source, language, inComment);
}

function changedRanges(segments: WordSegment[]): { start: number; end: number }[] {
  let pos = 0;
  const ranges: { start: number; end: number }[] = [];
  for (const seg of segments) {
    const next = pos + seg.text.length;
    if (seg.kind !== 'equal') ranges.push({ start: pos, end: next });
    pos = next;
  }
  return ranges;
}

function desktopLineHtml({
  text,
  other,
  language,
  side,
  useWordDiff,
  paintRange,
  wordSpan,
  line,
  runs,
}: {
  text: string;
  other?: string | null;
  language: string | null;
  side: 'old' | 'new';
  useWordDiff: boolean;
  paintRange?: { start: number; end: number };
  wordSpan?: number;
  line?: DiffLine;
  runs?: readonly HighlightRun[] | null;
}): string {
  const shown = displayLineContent(text);
  const start = paintRange?.start ?? 0;
  const end = paintRange?.end ?? shown.length;
  const wholeMarkup =
    (language === 'xml' || language === 'astro') &&
    (shown.includes('{{') || /(?:v-[\w:.-]*|[:@][\w:.-]*)\s*=/.test(shown));
  const wordText = wordSpan != null ? text.slice(0, wordSpan) : text;
  const wordOther = wordSpan != null && other != null ? other.slice(0, wordSpan) : other;
  let mark: { className: string; ranges: { start: number; end: number }[] } | undefined;
  if (
    useWordDiff &&
    !wholeMarkup &&
    wordOther != null &&
    wordOther !== wordText &&
    wordText.length <= MAX_HIGHLIGHT_LENGTH &&
    wordOther.length <= MAX_HIGHLIGHT_LENGTH
  ) {
    const diff = side === 'old' ? wordDiff(wordText, wordOther) : wordDiff(wordOther, wordText);
    const segs = side === 'old' ? diff.old : diff.new;
    mark = { className: wordMarkClass[side], ranges: changedRanges(segs) };
  }
  const cached = runs ?? (line ? runsFor(line) : undefined);
  return htmlFromRuns(text, cached, start, end, mark);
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
      const html = highlightMarkupLine(seg.text, language, state);
      state = highlighted.endsInComment;
      if (seg.kind === 'equal') return html;
      return `<span class="${changedClass}">${html}</span>`;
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

export function moreCharactersHtml(hidden: number, shown = MAX_HIGHLIGHT_LENGTH): string {
  const shownLabel = shown.toLocaleString('en-US');
  const rest = hidden.toLocaleString('en-US');
  return `<span class="ml-2 rounded-shape-sm bg-surface-raised px-1.5 text-faint" title="Only the first ${shownLabel} characters of this line are shown">… ${rest} more characters</span>`;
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
  paintRange,
  clipHint,
  runs,
}: {
  line: DiffLine;
  pair?: DiffLine | null;
  language: string | null;
  useWordDiff: boolean;
  side: 'old' | 'new';
  wrap: boolean;
  commentEpoch?: number;
  paint?: string;
  paintRange?: { start: number; end: number };
  /** Virtual rows set this when the chip fits. Wrapped rows show it on the clipped line. */
  clipHint?: boolean;
  runs?: readonly HighlightRun[] | null;
}) {
  // The compiler caches highlightedLineHtml on the stable line. Runs live in a
  // WeakMap, so a wrap row kept its first plain HTML until the tree remounted.
  'use no memo';
  const shown = displayLineContent(line.content);
  // Desktop wrap only paints the prefix syntect classifies. A 5000-character
  // wrapped line is what freezes a minified file, and the tail would be plain.
  const wrapClip = wrap && isDesktop();
  const wrapEnd = wrapClip ? Math.min(shown.length, HIGHLIGHT_PARSE_CHARS) : shown.length;
  const hidden = line.content.length - wrapEnd;
  const showHint = hidden > 0 && (wrapClip || (clipHint ?? paint == null));
  const html =
    highlightedLineHtml({
      text: line.content,
      other: pair?.content,
      language: lineLanguage(line, language),
      side,
      inComment: startsInComment(line),
      useWordDiff: useWordDiff && line.kind !== 'context' && !line.moved && !pair?.moved,
      paint,
      paintRange: wrapClip ? { start: 0, end: wrapEnd } : paintRange,
      wordSpan: wrapClip && shown.length > wrapEnd ? wrapEnd : undefined,
      line,
      runs,
    }) +
    (showHint
      ? moreCharactersHtml(hidden, wrapClip ? HIGHLIGHT_PARSE_CHARS : MAX_HIGHLIGHT_LENGTH)
      : '');

  return (
    <span
      data-hl={commentEpoch}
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

/** How one line is painted. `moved` keeps the +/- kind for stage; only the wash changes. */
export type LinePaint = DiffLine['kind'] | 'moved';

export function linePaint(line: Pick<DiffLine, 'kind' | 'moved'> | null | undefined): LinePaint {
  if (!line || line.kind === 'context') return 'context';
  return line.moved ? 'moved' : line.kind;
}

export function lineBg(kind: LinePaint): string {
  if (kind === 'addition') return 'bg-diff-line-add';
  if (kind === 'deletion') return 'bg-diff-line-del';
  if (kind === 'moved') return 'bg-diff-line-move';
  return '';
}

/**
 * Changed-line number plate. Context stays bare. A hovered hunk lifts the plate to the hover
 * tint (`--diff-gutter-changed-hover-a`) instead of drawing an edge.
 */
export function gutterBg(kind: LinePaint, hovered = false): string {
  if (kind === 'context') return '';
  return hovered
    ? 'bg-diff-gutter-changed-hover'
    : 'bg-diff-gutter-changed hover:bg-diff-gutter-changed-hover group-hover:bg-diff-gutter-changed-hover';
}

/**
 * Split gutter edge facing the code. One width for every row so the rule stays vertically
 * aligned — changed lines take the side color (deletion red / addition green / moved info),
 * the rest the subtle gutter border.
 */
export function splitGutterEdge(side: 'old' | 'new', changed: boolean | LinePaint = true): string {
  const width =
    side === 'old'
      ? 'border-l-[length:var(--diff-border-size)]'
      : 'border-r-[length:var(--diff-border-size)]';
  const paint: LinePaint =
    changed === true
      ? side === 'old'
        ? 'deletion'
        : 'addition'
      : changed === false
        ? 'context'
        : changed;
  const color =
    paint === 'moved'
      ? 'border-diff-move-ink'
      : paint === 'deletion'
        ? 'border-diff-del-ink'
        : paint === 'addition'
          ? 'border-diff-add-ink'
          : 'border-diff-gutter-border';
  return `${width} ${color}`;
}

/**
 * Inline (single-column) gutter edge facing the code. Same width for every row so the rule
 * stays aligned — deletion red, addition green, context the subtle gutter border.
 */
export function inlineGutterEdge(kind: LinePaint): string {
  const color =
    kind === 'deletion'
      ? 'border-diff-del-ink'
      : kind === 'addition'
        ? 'border-diff-add-ink'
        : kind === 'moved'
          ? 'border-diff-move-ink'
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
export function markerBefore(kind: DiffLine['kind'], paint: LinePaint = kind): string {
  if (kind !== 'addition' && kind !== 'deletion') return '';
  const ink =
    paint === 'moved'
      ? 'before:text-diff-move-ink'
      : kind === 'addition'
        ? 'before:text-diff-add-ink'
        : 'before:text-diff-del-ink';
  const glyph = kind === 'addition' ? '+' : '−';
  return `${MARKER_BASE} ${ink} before:content-['${glyph}']`;
}

export function gutter(no: number | null): string {
  return no === null ? '' : String(no);
}
