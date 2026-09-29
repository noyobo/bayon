import type { DiffLine, FileDiff } from '@bayon/core';
import { type WordSegment, wordDiff } from '@bayon/core';

export type { LinePair } from '@bayon/core';
export { pairHunkLines } from '@bayon/core';

import { cn, Kbd } from '@bayon/design-system';
import { logger } from '@/core/logger';
import {
  COMMENT_STATE_LINE_CAP,
  clearFileLine,
  displayLineContent,
  type EmbedFileSides,
  embeddedDiffLanguages,
  fileLineHtml,
  highlightLineState,
  highlightMarkupLine,
  highlightWindow,
  MAX_HIGHLIGHT_LENGTH,
  MAX_TOKEN_LENGTH,
  rememberFileLines,
  sliceHtml,
  supportsBlockComments,
} from '@/shared/highlight';
import { isDiffScrolling } from './scrollGate';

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

/** One idle slice. A long file must not tokenize every line in a single turn. */
const COMMENT_SLICE_MS = 12;

interface CommentWalk {
  stamp: string;
  /** -1 once the line walk has finished. */
  hunk: number;
  index: number;
  oldState: boolean;
  newState: boolean;
  previous: string | null;
  lines: number;
  slices: number;
  walkMs: number;
  maxSliceMs: number;
  overToken: number;
}

const commentWalks = new WeakMap<FileDiff, CommentWalk>();

export const lineLanguage = (line: DiffLine, language: string | null): string | null =>
  lineLanguages.get(line) ?? language;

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

function embedStamp(
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
): string {
  const body = !sides
    ? ''
    : Array.isArray(sides)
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

function fileBasename(path: string): string {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return slash >= 0 ? path.slice(slash + 1) : path;
}

function applyCommentLine(line: DiffLine, language: string | null, walk: CommentWalk) {
  if (line.content.length > MAX_TOKEN_LENGTH) walk.overToken += 1;
  const lang = lineLanguage(line, language);
  if (lang !== walk.previous) {
    walk.oldState = false;
    walk.newState = false;
    walk.previous = lang;
  }
  if (line.kind === 'deletion') {
    commentStates.set(line, walk.oldState);
    walk.oldState = highlightLineState(line.content, lang, walk.oldState).endsInComment;
    return;
  }
  if (line.kind === 'addition') {
    commentStates.set(line, walk.newState);
    walk.newState = highlightLineState(line.content, lang, walk.newState).endsInComment;
    return;
  }
  commentStates.set(line, walk.newState);
  const endsNew = highlightLineState(line.content, lang, walk.newState).endsInComment;
  const endsOld =
    walk.oldState === walk.newState
      ? endsNew
      : highlightLineState(line.content, lang, walk.oldState).endsInComment;
  walk.newState = endsNew;
  walk.oldState = endsOld;
}

function startCommentWalk(
  diff: FileDiff,
  language: string | null,
  sides: EmbedFileSides | readonly (EmbedFileSides | null)[] | null | undefined,
  stamp: string,
): CommentWalk {
  let total = 0;
  for (const hunk of diff.hunks) {
    total += hunk.lines.length;
    for (const line of hunk.lines) {
      lineLanguages.delete(line);
      clearFileLine(line);
    }
  }
  const overrides = embeddedDiffLanguages(diff.hunks, language, sides);
  if (overrides) {
    for (const [line, lang] of overrides) lineLanguages.set(line, lang);
  }
  rememberFileLines(diff.hunks, language, sides, (line) => lineLanguage(line, language));
  const skipLines =
    total > COMMENT_STATE_LINE_CAP || (!supportsBlockComments(language) && !overrides);
  const walk: CommentWalk = {
    stamp,
    hunk: skipLines ? -1 : 0,
    index: 0,
    oldState: false,
    newState: false,
    previous: language,
    lines: total,
    slices: 0,
    walkMs: 0,
    maxSliceMs: 0,
    overToken: 0,
  };
  commentWalks.set(diff, walk);
  return walk;
}

/**
 * Carry block-comment state for one slice of `diff`. Call again while `more` is set.
 * `changed` is false when this stamp was already finished.
 */
export function advanceCommentStates(
  diff: FileDiff,
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
  budgetMs = COMMENT_SLICE_MS,
): { changed: boolean; more: boolean } {
  const stamp = embedStamp(language, sides);
  const existing = commentWalks.get(diff);
  const same = existing?.stamp === stamp;
  const walk = same && existing ? existing : startCommentWalk(diff, language, sides, stamp);
  if (walk.hunk < 0) return { changed: !same, more: false };
  const t0 = performance.now();
  const deadline = t0 + budgetMs;
  let stepped = false;
  let more = false;
  while (walk.hunk < diff.hunks.length) {
    const hunk = diff.hunks[walk.hunk];
    if (!hunk) break;
    if (walk.index === 0) {
      walk.oldState = false;
      walk.newState = false;
      walk.previous = language;
    }
    while (walk.index < hunk.lines.length) {
      if (stepped && (performance.now() >= deadline || isDiffScrolling())) {
        more = true;
        break;
      }
      const line = hunk.lines[walk.index];
      if (line) applyCommentLine(line, language, walk);
      walk.index += 1;
      stepped = true;
    }
    if (more) break;
    walk.hunk += 1;
    walk.index = 0;
  }
  if (stepped) {
    const elapsed = performance.now() - t0;
    walk.slices += 1;
    walk.walkMs += elapsed;
    if (elapsed > walk.maxSliceMs) walk.maxSliceMs = elapsed;
  }
  if (!more) {
    walk.hunk = -1;
    if (walk.slices > 0) {
      void logger.perf('highlight.comment', {
        file: fileBasename(diff.path),
        lang: language ?? '',
        lines: walk.lines,
        slices: walk.slices,
        total_ms: Math.round(walk.walkMs),
        max_slice_ms: Math.round(walk.maxSliceMs),
        over_token: walk.overToken,
      });
    }
  }
  return { changed: true, more };
}

export const startsInComment = (line: DiffLine): boolean => commentStates.get(line) ?? false;

/** Intra-line mark. One pair so Diff and the conflict resolver paint the same wash. */
export const wordMarkClass = {
  old: 'rounded-shape-sm bg-diff-word-del',
  new: 'rounded-shape-sm bg-diff-word-add',
} as const;

/**
 * Highlight one code line. When `useWordDiff` and `other` differ, changed spans take
 * `wordMarkClass`. `paint` is the visible character range of `text` (Diff only).
 * The grammar runs on the whole line once; the range is sliced from those tokens.
 */
export function highlightedLineHtml({
  text,
  other = null,
  language,
  side,
  inComment,
  useWordDiff,
  paint,
  line,
  defer = false,
}: {
  text: string;
  other?: string | null;
  language: string | null;
  side: 'old' | 'new';
  inComment: boolean;
  useWordDiff: boolean;
  paint?: { start: number; end: number };
  line?: DiffLine;
  defer?: boolean;
}): string {
  const shown = displayLineContent(text);
  const start = paint?.start ?? 0;
  const end = paint?.end ?? shown.length;
  const whole =
    (language === 'xml' || language === 'astro') &&
    (shown.includes('{{') || /(?:v-[\w:.-]*|[:@][\w:.-]*)\s*=/.test(shown));
  const fileHtml = line ? fileLineHtml(line) : undefined;
  if (fileHtml && whole) {
    if (start === 0 && end >= shown.length) return fileHtml;
    return sliceHtml(fileHtml, start, end);
  }
  const word =
    useWordDiff &&
    !whole &&
    other != null &&
    other !== text &&
    text.length <= MAX_HIGHLIGHT_LENGTH &&
    other.length <= MAX_HIGHLIGHT_LENGTH;
  if (word && start === 0 && end >= shown.length) {
    const diff = side === 'old' ? wordDiff(text, other) : wordDiff(other, text);
    const segs = side === 'old' ? diff.old : diff.new;
    return segmentsToHtml(segs, language, wordMarkClass[side], inComment, defer);
  }
  let mark: { className: string; ranges: { start: number; end: number }[] } | undefined;
  if (word && other != null) {
    const diff = side === 'old' ? wordDiff(text, other) : wordDiff(other, text);
    const segs = side === 'old' ? diff.old : diff.new;
    mark = { className: wordMarkClass[side], ranges: changedRanges(segs) };
  }
  if (whole) {
    const html = highlightMarkupLine(shown, language, inComment, defer);
    if (start === 0 && end >= shown.length) return html;
    return sliceHtml(html, start, end);
  }
  return highlightWindow(shown, language, inComment, start, end, defer, mark);
}

export function segmentsToHtml(
  segments: WordSegment[],
  language: string | null,
  changedClass: string,
  inComment: boolean,
  defer = false,
): string {
  let state = inComment;
  return segments
    .map((seg) => {
      const highlighted = highlightLineState(seg.text, language, state, defer);
      const html = highlightMarkupLine(seg.text, language, state, defer);
      state = highlighted.endsInComment;
      if (seg.kind === 'equal') return html;
      return `<span class="${changedClass}">${html}</span>`;
    })
    .join('');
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

export function CodeLine({
  line,
  pair,
  language,
  useWordDiff,
  side,
  wrap,
  commentEpoch = 0,
  paint,
  scrollEpoch = 0,
}: {
  line: DiffLine;
  pair?: DiffLine | null;
  language: string | null;
  useWordDiff: boolean;
  side: 'old' | 'new';
  wrap: boolean;
  commentEpoch?: number;
  paint?: { start: number; end: number };
  scrollEpoch?: number;
}) {
  void commentEpoch;
  void scrollEpoch;
  const html = highlightedLineHtml({
    text: line.content,
    other: pair?.content,
    language: lineLanguage(line, language),
    side,
    inComment: startsInComment(line),
    useWordDiff: useWordDiff && line.kind !== 'context',
    paint,
    line,
    defer: isDiffScrolling(),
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
