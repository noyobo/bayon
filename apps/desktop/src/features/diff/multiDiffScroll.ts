/**
 * Stacked MultiDiff files sit in a column flex + gap scroller. Sticky titles and
 * flex gap make getBoundingClientRect a bad scroll target — a 6px miss keeps the
 * previous title stuck over the file we jumped to.
 *
 * End pad (docs/TOC scrollspy): the last file is often shorter than the
 * viewport, so it can never reach the top and the previous sticky title stays.
 * Pad = viewport − lastHeight − gap, as a sibling so it does not shrink the
 * content box the way padding-bottom on a border-box scroller would.
 */

export function stackedOffset(heights: readonly number[], index: number, gap: number): number {
  let y = 0;
  const last = Math.min(Math.max(index, 0), heights.length);
  for (let i = 0; i < last; i++) y += heights[i] + gap;
  return y;
}

export function stackedEndPad(viewport: number, lastHeight: number, gap: number): number {
  return Math.max(0, viewport - lastHeight - gap);
}

export function stackedIndexAt(
  heights: readonly number[],
  gap: number,
  scrollTop: number,
  maxScrollTop = Number.POSITIVE_INFINITY,
): number {
  if (heights.length === 0) return 0;
  if (maxScrollTop > 0 && scrollTop >= maxScrollTop - 1) return heights.length - 1;
  let y = 0;
  let current = 0;
  for (let i = 0; i < heights.length; i++) {
    if (y > scrollTop) break;
    current = i;
    y += heights[i] + gap;
  }
  return current;
}

export function stackedGap(root: HTMLElement): number {
  const n = Number.parseFloat(getComputedStyle(root).rowGap);
  return Number.isFinite(n) ? n : 0;
}

export function stackedInset(root: HTMLElement): number {
  const n = Number.parseFloat(getComputedStyle(root).paddingTop);
  return Number.isFinite(n) ? n : 0;
}

export function stackedHeights(root: HTMLElement): number[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(':scope > [data-multi-index]'),
    (el) => el.offsetHeight,
  );
}

export function stackedOffsetFromRoot(root: HTMLElement, index: number): number {
  return stackedInset(root) + stackedOffset(stackedHeights(root), index, stackedGap(root));
}

export const DIFF_STACK_LAYOUT_EVENT = 'diff-stack-layout';

/** Translate the shared scrollport into the visible slice of one file. */
export function stackedViewport(
  viewportTop: number,
  viewportHeight: number,
  contentTop: number,
  contentHeight: number,
): { offset: number; height: number } {
  return {
    offset: Math.max(0, viewportTop - contentTop),
    height: Math.max(
      0,
      Math.min(viewportTop + viewportHeight, contentTop + contentHeight) -
        Math.max(viewportTop, contentTop),
    ),
  };
}
