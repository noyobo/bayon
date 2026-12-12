import type { DiffLine, FileDiff } from '@bayon/core';
import { type WordSegment, wordDiff, wordDiffLines } from '@bayon/core';
import type { FileAssociation } from '@bayon/core/fileAssociations';

export type { LinePair } from '@bayon/core';
export { pairHunkLines } from '@bayon/core';

import { cn, Kbd } from '@bayon/design-system';
import { useUi } from '@/features/ui/store';
import { codeWhitespaceHtml } from '@/shared/codeWhitespace';
import {
  COMMENT_STATE_LINE_CAP,
  type DesktopHighlightLine,
  diffFileLanguages,
  displayLineContent,
  type EmbedFileSides,
  HIGHLIGHT_PARSE_CHARS,
  type HighlightRun,
  highlightLineState,
  highlightMarkupLine,
  htmlFromRuns,
  isDesktop,
  MAX_HIGHLIGHT_LENGTH,
  runsFor,
  runsFromHtml,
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
const lineLanguages = new WeakMap<DiffLine, string | null>();
const preparedDiffs = new WeakMap<FileDiff, string>();

interface WordBlock {
  old: DiffLine[];
  new: DiffLine[];
  segments?: Map<DiffLine, WordSegment[]>;
}

const wordBlocks = new WeakMap<DiffLine, WordBlock>();
const preparedWordBlocks = new WeakSet<FileDiff>();

function prepareWordBlocks(diff: FileDiff): void {
  if (preparedWordBlocks.has(diff)) return;
  preparedWordBlocks.add(diff);
  for (const hunk of diff.hunks) {
    let block: WordBlock = { old: [], new: [] };
    const flush = () => {
      const { old, new: next } = block;
      if (
        ((old.length === 1 && next.length > 1) || (next.length === 1 && old.length > 1)) &&
        ![...old, ...next].some((line) => line.moved)
      ) {
        for (const line of [...old, ...next]) wordBlocks.set(line, block);
      }
      block = { old: [], new: [] };
    };
    for (const line of hunk.lines) {
      wordBlocks.delete(line);
      if (line.kind === 'deletion') block.old.push(line);
      else if (line.kind === 'addition') block.new.push(line);
      else flush();
    }
    flush();
  }
}

function lineWordSegments(
  text: string,
  other: string | null | undefined,
  side: 'old' | 'new',
  line?: DiffLine,
): WordSegment[] | undefined {
  const block = line && wordBlocks.get(line);
  if (block && line) {
    if (!block.segments) {
      const result = wordDiffLines(
        block.old.map((item) => item.content),
        block.new.map((item) => item.content),
      );
      const segments = new Map<DiffLine, WordSegment[]>();
      for (const key of ['old', 'new'] as const) {
        block[key].forEach((item, index) => segments.set(item, result[key][index]));
      }
      block.segments = segments;
    }
    return block.segments.get(line);
  }
  if (other == null || other === text) return undefined;
  const diff = side === 'old' ? wordDiff(text, other) : wordDiff(other, text);
  return diff[side];
}

export const lineLanguage = (line: DiffLine, language: string | null): string | null =>
  lineLanguages.has(line) ? lineLanguages.get(line)! : language;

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
  associations: readonly FileAssociation[] = [],
): boolean {
  for (const hunk of diff.hunks) {
    for (const line of hunk.lines) lineLanguages.delete(line);
  }
  const overrides = diffFileLanguages(diff, language, sides, associations);
  for (const [line, lang] of overrides) lineLanguages.set(line, lang);
  return overrides.size > 0;
}

/** Full lines in paint order. The desktop classify module clips and slices them. */
export function diffHighlightLines(
  diff: FileDiff,
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
  associations: readonly FileAssociation[] = [],
): DesktopHighlightLine[] {
  prepareWordBlocks(diff);
  assignLineLanguages(diff, language, sides, associations);
  const lines: DesktopHighlightLine[] = [];
  for (const hunk of diff.hunks) {
    hunk.lines.forEach((line, index) => {
      lines.push({
        key: line,
        text: line.content,
        language: lineLanguage(line, language),
        kind: line.kind,
        ...(index === 0 ? { fresh: true } : {}),
      });
    });
  }
  return lines;
}

export function prepareCommentStates(
  diff: FileDiff,
  language: string | null,
  sides?: EmbedFileSides | readonly (EmbedFileSides | null)[] | null,
  associations: readonly FileAssociation[] = [],
): boolean {
  const stamp = `${embedStamp(language, sides)}\0${JSON.stringify(associations)}`;
  if (preparedDiffs.get(diff) === stamp) return false;
  preparedDiffs.set(diff, stamp);
  prepareWordBlocks(diff);
  let total = 0;
  for (const hunk of diff.hunks) total += hunk.lines.length;
  if (total > COMMENT_STATE_LINE_CAP) return true;
  const overrides = assignLineLanguages(diff, language, sides, associations);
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
 * Highlight one code line. The grammar sees the whole line. A viewport slice is only
 * which columns get painted, and a word diff is only a background on top of those tokens.
 * The desktop app paints from syntect runs and does not tokenize here.
 */
export function highlightedLineHtml({
  text,
  other = null,
  language,
  side,
  inComment,
  useWordDiff,
  paintRange,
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
      line,
      runs,
    });
  }
  const shown = displayLineContent(text);
  const start = paintRange ? Math.min(shown.length, Math.max(0, paintRange.start)) : 0;
  const end = paintRange ? Math.min(shown.length, Math.max(start, paintRange.end)) : shown.length;
  let mark: { className: string; ranges: { start: number; end: number }[] } | undefined;
  const segments = useWordDiff ? lineWordSegments(text, other, side, line) : undefined;
  if (segments) mark = { className: wordMarkClass[side], ranges: changedRanges(segments) };
  const syntax = runsFromHtml(highlightMarkupLine(text, language, inComment));
  return htmlFromRuns(text, syntax, start, end, mark);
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
  line,
  runs,
}: {
  text: string;
  other?: string | null;
  language: string | null;
  side: 'old' | 'new';
  useWordDiff: boolean;
  paintRange?: { start: number; end: number };
  line?: DiffLine;
  runs?: readonly HighlightRun[] | null;
}): string {
  const shown = displayLineContent(text);
  const start = paintRange?.start ?? 0;
  const end = paintRange?.end ?? shown.length;
  let mark: { className: string; ranges: { start: number; end: number }[] } | undefined;
  const segments = useWordDiff ? lineWordSegments(text, other, side, line) : undefined;
  if (segments) mark = { className: wordMarkClass[side], ranges: changedRanges(segments) };
  const cached = runs ?? (line ? runsFor(line) : undefined);
  return htmlFromRuns(text, cached, start, end, mark);
}

export function moreCharactersHtml(hidden: number, shown = MAX_HIGHLIGHT_LENGTH): string {
  const shownLabel = shown.toLocaleString('en-US');
  const rest = hidden.toLocaleString('en-US');
  return `<span data-diff-clip-hint class="ml-2 rounded-shape-sm bg-surface-raised px-1.5 text-faint" title="Only the first ${shownLabel} characters of this line are shown">… ${rest} more characters</span>`;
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
  paintOffset,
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
  /** Hidden part of the first painted glyph, so panning keeps sub-character precision. */
  paintOffset?: number;
  /** Virtual rows set this when the chip fits. Wrapped rows show it on the clipped line. */
  clipHint?: boolean;
  runs?: readonly HighlightRun[] | null;
}) {
  // The compiler caches highlightedLineHtml on the stable line. Runs live in a
  // WeakMap, so a wrap row kept its first plain HTML until the tree remounted.
  'use no memo';
  const showWhitespace = useUi((s) => s.showWhitespace);
  const shown = displayLineContent(line.content);
  // Desktop wrap only paints the prefix syntect classifies. A 5000-character
  // wrapped line is what freezes a minified file, and the tail would be plain.
  const wrapClip = wrap && isDesktop();
  const wrapEnd = wrapClip ? Math.min(shown.length, HIGHLIGHT_PARSE_CHARS) : shown.length;
  const hidden = line.content.length - wrapEnd;
  const showHint = hidden > 0 && (wrapClip || (clipHint ?? paint == null));
  const html =
    codeWhitespaceHtml(
      highlightedLineHtml({
        text: line.content,
        other: pair?.content,
        language: lineLanguage(line, language),
        side,
        inComment: startsInComment(line),
        useWordDiff: useWordDiff && line.kind !== 'context' && !line.moved && !pair?.moved,
        paint,
        paintRange: wrapClip ? { start: 0, end: wrapEnd } : paintRange,
        line,
        runs,
      }),
      showWhitespace,
    ) +
    (showHint
      ? moreCharactersHtml(hidden, wrapClip ? HIGHLIGHT_PARSE_CHARS : MAX_HIGHLIGHT_LENGTH)
      : '');

  return (
    <span
      data-diff-source
      data-hl={commentEpoch}
      style={paintOffset ? { position: 'relative', left: -paintOffset } : undefined}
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
export const INLINE_MARKER_WIDTH = 12;
export const MARKER_PAD = 'pl-[var(--diff-marker-width)]';

const MARKER_BASE =
  'before:pointer-events-none before:absolute before:left-0 before:top-0 before:w-[var(--diff-marker-width)] before:select-none before:text-center before:font-mono before:text-xs before:leading-5';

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
  const glyph = kind === 'addition' ? "before:content-['+']" : "before:content-['−']";
  return `${MARKER_BASE} ${ink} ${glyph}`;
}

export function gutter(no: number | null): string {
  return no === null ? '' : String(no);
}
