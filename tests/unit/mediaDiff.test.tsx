import { afterEach, describe, expect, it } from 'bun:test';
import { isFontDiff, isPdfDiff } from '@bayon/core';
import { cleanup, render } from '@testing-library/react';
import { demoFontDiff, demoPdfDiff } from '../../apps/desktop/src/core/demo';
import { FontDiff } from '../../apps/desktop/src/features/diff/FontDiff';
import { PdfDiff } from '../../apps/desktop/src/features/diff/PdfDiff';

afterEach(cleanup);

describe('media kind guards', () => {
  it('recognises pdf and font diffs, tolerates missing flags', () => {
    expect(isPdfDiff(demoPdfDiff)).toBe(true);
    expect(isFontDiff(demoPdfDiff)).toBe(false);
    expect(isFontDiff(demoFontDiff)).toBe(true);
    expect(isPdfDiff(demoFontDiff)).toBe(false);
    expect(isPdfDiff({} as never)).toBe(false);
    expect(isFontDiff(undefined)).toBe(false);
  });
});

describe('pdf diff', () => {
  it('labels both sides and points each frame at a PDF data URL', () => {
    const view = render(<PdfDiff diff={demoPdfDiff} />);
    expect(view.getByText('Deleted')).toBeTruthy();
    expect(view.getByText('Added')).toBeTruthy();
    const frames = view.getAllByTitle(/Deleted|Added/);
    expect(frames).toHaveLength(2);
    expect(frames[0]!.getAttribute('src')).toContain('data:application/pdf;base64,');
    expect(frames[1]!.getAttribute('src')).toContain('data:application/pdf;base64,');
  });

  it('falls back when neither side has bytes', () => {
    const view = render(<PdfDiff diff={{ ...demoPdfDiff, oldImage: null, newImage: null }} />);
    expect(view.getByText('PDF unavailable')).toBeTruthy();
  });
});

describe('font diff', () => {
  it('labels both sides; without FontFace it degrades to the unavailable state', () => {
    const view = render(<FontDiff diff={demoFontDiff} />);
    expect(view.getByText('Deleted')).toBeTruthy();
    expect(view.getByText('Added')).toBeTruthy();
    // happy-dom ships no FontFace, so both samples show the fallback copy.
    expect(view.getAllByText('Font unavailable')).toHaveLength(2);
  });

  it('falls back when neither side has bytes', () => {
    const view = render(<FontDiff diff={{ ...demoFontDiff, oldImage: null, newImage: null }} />);
    expect(view.getByText('Font unavailable')).toBeTruthy();
  });
});
