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
