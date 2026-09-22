import { displayLineContent, MONO_CHAR_W } from '@/shared/highlight';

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

const MEASURE_CANDIDATES = 20;

export function contentWidth(lines: Iterable<string>): number {
  const top: { content: string; est: number }[] = [];
  for (const content of lines) {
    const est = visualLength(content);
    if (top.length === MEASURE_CANDIDATES && est <= top[top.length - 1].est) continue;
    let i = top.length;
    while (i > 0 && top[i - 1]!.est < est) i--;
    top.splice(i, 0, { content, est });
    if (top.length > MEASURE_CANDIDATES) top.pop();
  }
  let max = 30 * CHAR_W;
  for (const c of top) max = Math.max(max, measureWidth(c.content));
  return Math.ceil(max) + 32;
}
