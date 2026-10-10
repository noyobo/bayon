import type { FileDiff } from '@bayon/core';
import { cn } from '@bayon/design-system';
import { Check, Minus } from 'lucide-react';

/**
 * One hunk row. Matches Tailwind `leading-5` (1.25rem at the 16px root).
 * Inline and split virtual rows read this. A second
 * number here is what makes switching files jump.
 */
export const LINE_H = 20;

/** Hunk chrome (@@ header, expand / unmodified). Taller than a code line for actions. */
export const HEADER_H = 20;

/** Chrome stacks one row per expand action; every painter uses the same geometry. */
export function diffRowHeight(row: { kind: string; buttons?: readonly unknown[] }): number {
  if (row.kind === 'expand' || row.kind === 'header') {
    return HEADER_H * Math.max(1, row.buttons?.length ?? 0);
  }
  return LINE_H;
}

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
  'block w-[var(--diff-gutter-width)] shrink-0 select-none overflow-hidden pr-[var(--diff-gutter-padding)]',
  'text-right font-mono text-[10px] leading-5 text-diff-gutter-text',
].join(' ');

export function diffGutterDigits(diff: FileDiff | null, lineCount = 0): number {
  let maximum = lineCount;
  for (const hunk of diff?.hunks ?? []) {
    maximum = Math.max(
      maximum,
      hunk.oldStart + Math.max(0, hunk.oldLines - 1),
      hunk.newStart + Math.max(0, hunk.newLines - 1),
    );
    for (const line of hunk.lines) {
      maximum = Math.max(maximum, line.oldLineNo ?? 0, line.newLineNo ?? 0);
    }
  }
  return Math.max(2, Math.floor(Math.log10(Math.max(1, maximum))) + 1);
}

export const hunkHeaderTextClass =
  'min-w-0 flex-1 truncate font-mono text-[10px] leading-5 text-diff-chrome-text';

export function DiffSelectionMark({
  checked,
  partial = false,
  className,
}: {
  checked: boolean;
  partial?: boolean;
  className: string;
}) {
  const Icon = partial ? Minus : Check;
  return (
    <span className="pointer-events-none absolute left-0 top-0 flex size-[var(--diff-selection-slot)] items-center justify-center">
      <Icon
        aria-hidden
        className={cn(
          'size-3',
          className,
          !checked &&
            !partial &&
            'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
        )}
      />
    </span>
  );
}

export function DiffGutter({
  text,
  className,
  selection,
}: {
  text: string;
  className?: string;
  selection?: { checked: boolean; label: string; onToggle: () => void };
}) {
  if (selection)
    return (
      <button
        type="button"
        aria-label={selection.label}
        aria-pressed={selection.checked}
        className={cn(
          gutterClass,
          'group relative cursor-pointer hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring',
          className,
        )}
        onClick={selection.onToggle}
      >
        <DiffSelectionMark checked={selection.checked} className="text-diff-line-check" />
        {text}
      </button>
    );
  return <span className={cn(gutterClass, className)}>{text}</span>;
}
