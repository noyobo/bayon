import { describe, expect, it } from 'bun:test';
import { DEMO_LONG_DIFF_LINE } from '../../apps/desktop/src/core/demo';
import {
  contentWidth,
  lineWindow,
  wrappedLineHeight,
} from '../../apps/desktop/src/features/diff/layout/diffMeasure';

// contentWidth adds a fixed 32px trailing pad.
const paintedWidth = (line: string) => contentWidth([line]) - 32;

describe('diff horizontal measurement', () => {
  it('counts wide glyphs by advance, not by character count', () => {
    const ascii = paintedWidth('0'.repeat(10));
    const wide = paintedWidth('中'.repeat(10));
    expect(wide).toBeGreaterThan(ascii * 1.5);
  });

  it('slices a Chinese line at the glyph the scroll position reaches', () => {
    const line = '中'.repeat(20);
    const wide = paintedWidth(line) / line.length;
    expect(lineWindow(line, wide * 5, 100).start).toBe(5);
  });

  it('wraps wide lines into more rows than ASCII at the same width', () => {
    const charW = paintedWidth('0'.repeat(10)) / 10;
    const ascii = wrappedLineHeight('0'.repeat(20), charW * 10);
    const wide = wrappedLineHeight('中'.repeat(20), charW * 10);
    expect(wide).toBeGreaterThan(ascii);
  });

  it('demo graph diff keeps a mixed-width line the pane cannot show at once', () => {
    expect(DEMO_LONG_DIFF_LINE.length).toBeGreaterThan(400);
    expect(/[^\x00-\x7f]/.test(DEMO_LONG_DIFF_LINE)).toBe(true);
  });
});
