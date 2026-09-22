import { cn } from '@bayon/design-system';

/**
 * One hunk row. Matches Tailwind `leading-5` (1.25rem at the 16px root).
 * Every painter — virtual, wrapped, inline, split — reads this. A second
 * number here is what makes switching files jump.
 */
export const LINE_H = 20;

/** Hunk chrome (@@ header, expand / unmodified). Taller than a code line for actions. */
export const HEADER_H = 20;

export function rowStyle(height: number = LINE_H): React.CSSProperties {
  return { height, overflow: 'hidden' };
}

export function frameStyle(height: number): React.CSSProperties {
  // Fill the dock the empty state just left, and lock the scroll height so
  // the first paint cannot shrink and then grow.
  return { height, minHeight: '100%' };
}

export function placedRow(
  start: number,
  size: number,
  overflow: 'hidden' | 'visible' = 'hidden',
): React.CSSProperties {
  return {
    top: 0,
    height: size,
    overflow,
    transform: `translateY(${start}px)`,
  };
}

/**
 * Full-bleed chrome plate — @@ header, EOF, expand.
 * Opaque accent tint (--diff-chrome); covers gutters and code as one bar.
 */
export const CHROME_BG = 'bg-diff-chrome';

/** Hairline drawn inside the row so it cannot change the 20px stride. */
export function seam(edge: 'top' | 'bottom' | 'both', bg = CHROME_BG): string {
  const top = 'shadow-[inset_0_1px_0_hsl(var(--diff-seam))]';
  const bottom = 'shadow-[inset_0_-1px_0_hsl(var(--diff-seam))]';
  const both = 'shadow-[inset_0_1px_0_hsl(var(--diff-seam)),inset_0_-1px_0_hsl(var(--diff-seam))]';
  return cn(bg, edge === 'top' ? top : edge === 'bottom' ? bottom : both);
}

/** Skip an edge that already has a neighbor's rule, so two hairlines don't read as 2px. */
export function hunkRule(flushTop: boolean, flushBottom = false): string {
  if (flushTop && flushBottom) return CHROME_BG;
  if (flushBottom) return seam('top');
  return seam(flushTop ? 'bottom' : 'both');
}

export function eofRule(flushBottom = false): string {
  return seam(flushBottom ? 'top' : 'both', CHROME_BG);
}

/**
 * True when painted diff content reaches the scrollport bottom.
 * Prefer `data-diff-content-h` — VirtualDiff's frame uses `minHeight: 100%`, so
 * scrollHeight alone always looks full even for a short file.
 */
export function contentReachesBottom(scroll: HTMLElement): boolean {
  const marked = scroll.querySelector('[data-diff-content-h]') as HTMLElement | null;
  if (marked) {
    const h = Number(marked.dataset.diffContentH);
    if (Number.isFinite(h)) return h >= scroll.clientHeight;
  }
  const body = scroll.querySelector('[data-diff-body]') as HTMLElement | null;
  if (body) return body.offsetHeight >= scroll.clientHeight;
  return false;
}

export const gutterClass = [
  'block w-10 shrink-0 select-none overflow-hidden pr-1.5',
  'text-right font-mono text-[10px] leading-5 text-diff-gutter-text',
].join(' ');

export const hunkHeaderTextClass =
  'min-w-0 flex-1 truncate font-mono text-[10px] leading-5 text-diff-chrome-text';

export function DiffGutter({ text, className }: { text: string; className?: string }) {
  return <span className={cn(gutterClass, className)}>{text}</span>;
}
