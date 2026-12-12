import {
  displayLineContent,
  HIGHLIGHT_PARSE_CHARS,
  MAX_HIGHLIGHT_LENGTH,
  MONO_CHAR_W,
} from '@/shared/highlight';
import { type FlatRow, flatRowHeight } from '../model/flatDiff';
import { LINE_H } from './rowMetrics';

/** Room so the "N more characters" chip can scroll fully into the pane. */
export const MORE_CHARACTERS_PAD = 220;

const CHAR_W = MONO_CHAR_W;
const TAB_SIZE = 4;

/** East Asian wide/fullwidth code points render outside the mono cell. */
function isWide(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f000 && cp <= 0x1f2ff) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
let measureFont: string | undefined;

function resolveMeasureFont(ctx: CanvasRenderingContext2D): string {
  ctx.font = '10px serif';
  const sentinel = ctx.font;
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-mono')
    .replace(/\s+/g, ' ')
    .trim();
  const candidates = [
    family ? `12px ${family}` : '',
    '12px "Maple Mono NF CN", "Maple Mono NF", "JetBrains Mono", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", monospace',
    '12px monospace',
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    ctx.font = candidate;
    if (ctx.font !== sentinel) return ctx.font;
  }
  return ctx.font;
}

/** Canvas-free estimate for tests and for a canvas-less paint. */
function plainAdvance(cp: number, col: number): number {
  if (cp === 9) {
    const tab = CHAR_W * TAB_SIZE;
    return tab - (col % tab);
  }
  return isWide(cp) ? CHAR_W * 2 : CHAR_W;
}

function plainWidth(content: string): number {
  let px = 0;
  for (let i = 0; i < content.length; ) {
    const cp = content.codePointAt(i) ?? 0;
    px += plainAdvance(cp, px);
    i += cp > 0xffff ? 2 : 1;
  }
  return px;
}

export function measureWidth(content: string): number {
  if (measureCtx === undefined) {
    measureCtx =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    if (measureCtx) measureFont = resolveMeasureFont(measureCtx);
  }
  if (!measureCtx) return plainWidth(content);
  if (measureFont) measureCtx.font = measureFont;
  return measureCtx.measureText(displayLineContent(content).replace(/\t/g, '    ')).width;
}

let monoPx: number | undefined;

/** One canvas measure for the mono font. Scroll slices with this, it does not measure each row. */
function charPx(): number {
  if (monoPx === undefined) {
    const sample = '00000000000000000000';
    const width = measureWidth(sample);
    monoPx = width > 0 ? width / sample.length : MONO_CHAR_W;
  }
  return monoPx;
}

let wideCharWidth: number | undefined;

/** Measured advance of a wide glyph. A CJK fallback may be 12px while a mono 2-cell glyph is wider. */
function wideCharPx(): number {
  if (wideCharWidth === undefined) {
    const sample = '中'.repeat(10);
    const width = measureWidth(sample);
    wideCharWidth = width > 0 ? width / sample.length : CHAR_W * 2;
  }
  return wideCharWidth;
}

/** Advance in px for one code point starting at pixel column `col`. Tabs snap like CSS. */
function advanceOf(cp: number, col: number): number {
  if (cp === 9) {
    const tab = charPx() * TAB_SIZE;
    return tab - (col % tab);
  }
  return isWide(cp) ? wideCharPx() : charPx();
}

/** Painted width of one source line: glyph advances, not a character count. */
function linePx(content: string): number {
  const text = displayLineContent(content);
  let px = 0;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i) ?? 0;
    px += advanceOf(cp, px);
    i += cp > 0xffff ? 2 : 1;
  }
  return px;
}

export function contentWidth(lines: Iterable<string>): number {
  let max = 30;
  let truncated = false;
  for (const content of lines) {
    if (content.length > MAX_HIGHLIGHT_LENGTH) truncated = true;
    max = Math.max(max, linePx(content));
  }
  let width = max;
  if (truncated) width += MORE_CHARACTERS_PAD;
  return Math.ceil(width) + 32;
}

/** Wrapped row height from the prefix the desktop paints. Same formula for the virtualizer and Find. */
export function wrappedLineHeight(content: string, textWidth: number): number {
  const chars = Math.min(content.length, HIGHLIGHT_PARSE_CHARS);
  const limit = Math.max(charPx(), textWidth);
  let lines = 1;
  let col = 0;
  for (let i = 0; i < chars; ) {
    const cp = content.codePointAt(i) ?? 0;
    const step = cp > 0xffff ? 2 : 1;
    let advance = advanceOf(cp, col);
    if (col > 0 && col + advance > limit) {
      lines += 1;
      col = 0;
      advance = advanceOf(cp, col);
    }
    col += advance;
    i += step;
  }
  if (content.length > chars) lines += 1;
  return lines * LINE_H;
}

export function wrappedFlatRowHeight(row: FlatRow, textWidth: number): number {
  if (row.kind === 'header' || row.kind === 'expand') return flatRowHeight(row);
  if (row.kind === 'eof') return LINE_H;
  if (row.kind === 'line') return wrappedLineHeight(row.line.content, textWidth);
  const left = row.left ? wrappedLineHeight(row.left.content, textWidth) : LINE_H;
  const right = row.right ? wrappedLineHeight(row.right.content, textWidth) : LINE_H;
  return Math.max(left, right, LINE_H);
}

const PAN_BUCKET = 160;
const PAN_SLICE = 480;

/** Character range the visible rows actually paint, quantized so one pixel of pan does not reparse. */
export function paintedCharWindow(
  contents: Iterable<string>,
  panX: number,
  viewW: number,
): { from: number; to: number } {
  let first = MAX_HIGHLIGHT_LENGTH;
  let last = 0;
  for (const content of contents) {
    const win = lineWindow(content, panX, viewW);
    first = Math.min(first, win.start);
    last = Math.max(last, win.end);
  }
  if (last === 0) return { from: 0, to: HIGHLIGHT_PARSE_CHARS };
  const from = Math.floor(first / PAN_BUCKET) * PAN_BUCKET;
  let to = Math.ceil(last / PAN_BUCKET) * PAN_BUCKET;
  if (to - from > PAN_SLICE) to = from + PAN_SLICE;
  return { from, to: Math.min(to, MAX_HIGHLIGHT_LENGTH) };
}

function previousBoundary(index: number): number {
  return Math.max(0, index - 1);
}

/** Visible slice of a clipped line. `offset` is the hidden part of the first painted glyph. */
export function lineWindow(content: string, scrollX: number, viewportW: number) {
  const shown = displayLineContent(content);
  const x = Math.max(0, scrollX);
  let start = 0;
  let startPx = 0;
  while (start < shown.length) {
    const cp = shown.codePointAt(start) ?? 0;
    const advance = advanceOf(cp, startPx);
    if (startPx + advance > x) break;
    startPx += advance;
    start += cp > 0xffff ? 2 : 1;
  }
  if (start > 0 && start < shown.length && (shown.charCodeAt(start) & 0xfc00) === 0xdc00) {
    start = previousBoundary(start);
    startPx = linePx(shown.slice(0, start));
  }
  const width = viewportW > 0 ? viewportW : 960;
  const margin = Math.max(wideCharPx(), charPx()) * 2;
  let end = start;
  let endPx = startPx;
  while (end < shown.length) {
    const cp = shown.codePointAt(end) ?? 0;
    endPx += advanceOf(cp, endPx);
    end += cp > 0xffff ? 2 : 1;
    if (endPx - startPx >= width + margin) break;
  }
  const hidden = content.length - shown.length;
  const remain = hidden > 0 ? linePx(shown) - startPx : 0;
  return {
    text: start === 0 && end >= shown.length ? shown : shown.slice(start, end),
    start,
    end,
    offset: Math.max(0, x - startPx),
    hint: hidden > 0 && remain + MORE_CHARACTERS_PAD <= width + 8,
  };
}
