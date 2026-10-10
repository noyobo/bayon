import {
  displayLineContent,
  HIGHLIGHT_PARSE_CHARS,
  MAX_HIGHLIGHT_LENGTH,
  MONO_CHAR_W,
  windowedLineSpan,
} from '@/shared/highlight';
import { type FlatRow, flatRowHeight } from '../model/flatDiff';
import { LINE_H } from './rowMetrics';

/** Room so the "N more characters" chip can scroll fully into the pane. */
export const MORE_CHARACTERS_PAD = 220;

const CHAR_W = MONO_CHAR_W;

function visualLength(content: string): number {
  const text = displayLineContent(content);
  let extra = 0;
  for (let i = 0; i < text.length; i++) if (text[i] === '\t') extra += 3;
  return text.length + extra;
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
let measureFont: string | undefined;

function resolveMeasureFont(ctx: CanvasRenderingContext2D): string {
  ctx.font = '10px serif';
  const sentinel = ctx.font;
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim();
  const candidates = [
    family ? `12px ${family}` : '',
    '12px "JetBrains Mono", monospace',
    '12px monospace',
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    ctx.font = candidate;
    if (ctx.font !== sentinel) return ctx.font;
  }
  return ctx.font;
}

export function measureWidth(content: string): number {
  if (measureCtx === undefined) {
    measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) measureFont = resolveMeasureFont(measureCtx);
  }
  if (!measureCtx) return visualLength(content) * CHAR_W;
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

export function contentWidth(lines: Iterable<string>): number {
  const px = charPx();
  let max = 30;
  let truncated = false;
  for (const content of lines) {
    if (content.length > MAX_HIGHLIGHT_LENGTH) truncated = true;
    max = Math.max(max, visualLength(content));
  }
  let width = max * px;
  if (truncated) width += MORE_CHARACTERS_PAD;
  return Math.ceil(width) + 32;
}

/** Wrapped row height from the prefix the desktop paints. Same formula for the virtualizer and Find. */
export function wrappedLineHeight(content: string, textWidth: number): number {
  const chars = Math.min(content.length, HIGHLIGHT_PARSE_CHARS);
  const px = charPx();
  const per = Math.max(1, Math.floor(Math.max(px, textWidth) / px));
  let lines = Math.ceil(chars / per);
  if (content.length > chars) lines += 1;
  if (lines < 1) lines = 1;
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
const PAN_PROBE = 'x'.repeat(MAX_HIGHLIGHT_LENGTH);

/** Scroll position quantized to a character window. One pixel of pan does not change it. */
export function stableCharWindow(panX: number, viewW: number): { from: number; to: number } {
  const probe = lineWindow(PAN_PROBE, panX, viewW);
  const from = Math.floor(probe.start / PAN_BUCKET) * PAN_BUCKET;
  let to = Math.ceil(probe.end / PAN_BUCKET) * PAN_BUCKET;
  if (to - from > PAN_SLICE) to = from + PAN_SLICE;
  return { from, to: Math.min(to, MAX_HIGHLIGHT_LENGTH) };
}

/** Visible slice of a clipped line. `hint` is true when the chip fits in the pane. */
export function lineWindow(content: string, scrollX: number, viewportW: number) {
  const shown = displayLineContent(content);
  const px = charPx();
  const span = windowedLineSpan(content, scrollX, viewportW, px);
  const hidden = content.length - shown.length;
  const remain = (shown.length - span.start) * px;
  const width = viewportW > 0 ? viewportW : 960;
  return {
    text: span.text,
    start: span.start,
    end: span.end,
    hint: hidden > 0 && remain + MORE_CHARACTERS_PAD <= width + 8,
  };
}
