import { describe, expect, it } from 'bun:test';
import {
  computeTabWidth,
  computeUnpinnedWidth,
  TAB_GAP_PX,
  TAB_SIZE,
} from '../../packages/design-system/src/lib/tabWidth';

describe('computeTabWidth', () => {
  it('caps a single tab at max when the strip is wide', () => {
    expect(computeTabWidth(800, 1, TAB_SIZE.md.min, TAB_SIZE.md.max)).toBe(TAB_SIZE.md.max);
  });

  it('splits leftover space across many tabs', () => {
    expect(computeTabWidth(400, 4, TAB_SIZE.md.min, TAB_SIZE.md.max)).toBe(100);
  });

  it('floors at min when tabs would overflow', () => {
    expect(computeTabWidth(200, 8, TAB_SIZE.md.min, TAB_SIZE.md.max)).toBe(TAB_SIZE.md.min);
  });

  it('returns 0 when there are no tabs', () => {
    expect(computeTabWidth(400, 0, TAB_SIZE.md.min, TAB_SIZE.md.max)).toBe(0);
  });
});

describe('computeUnpinnedWidth', () => {
  it('reserves pinned slots and gaps before splitting', () => {
    const pinned = 2;
    const unpinned = 3;
    const available = 400;
    const leftover = available - pinned * TAB_SIZE.md.pinned - (pinned + unpinned - 1) * TAB_GAP_PX;
    expect(
      computeUnpinnedWidth(
        available,
        unpinned,
        pinned,
        TAB_SIZE.md.min,
        TAB_SIZE.md.max,
        TAB_SIZE.md.pinned,
      ),
    ).toBe(computeTabWidth(leftover, unpinned, TAB_SIZE.md.min, TAB_SIZE.md.max));
  });
});
