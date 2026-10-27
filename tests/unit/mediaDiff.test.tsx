import { afterEach, describe, expect, it } from 'bun:test';
import { isAudioDiff, isFontDiff, isPdfDiff, isVideoDiff } from '@bayon/core';
import { cleanup, render } from '@testing-library/react';
import {
  demoAudioDiff,
  demoFontDiff,
  demoPdfDiff,
  demoVideoDiff,
} from '../../apps/desktop/src/core/demo';
import { AudioDiff } from '../../apps/desktop/src/features/diff/AudioDiff';
import { FontDiff } from '../../apps/desktop/src/features/diff/FontDiff';
import { PdfDiff } from '../../apps/desktop/src/features/diff/PdfDiff';
import { VideoDiff } from '../../apps/desktop/src/features/diff/VideoDiff';
import type { DiffViewContext } from '../../apps/desktop/src/features/file-view/fileViewContext';

afterEach(cleanup);

const workingContext: DiffViewContext = {
  purpose: 'working',
  readingKey: 'working-key',
  repoPath: '/demo',
  target: { path: 'assets/tone.mp3', staged: false },
};

describe('media kind guards', () => {
  it('recognises pdf and font diffs, tolerates missing flags', () => {
    expect(isPdfDiff(demoPdfDiff)).toBe(true);
    expect(isFontDiff(demoPdfDiff)).toBe(false);
    expect(isFontDiff(demoFontDiff)).toBe(true);
    expect(isPdfDiff(demoFontDiff)).toBe(false);
    expect(isPdfDiff({} as never)).toBe(false);
    expect(isFontDiff(undefined)).toBe(false);
  });

  it('recognises audio and video diffs', () => {
    expect(isAudioDiff(demoAudioDiff)).toBe(true);
    expect(isAudioDiff(demoPdfDiff)).toBe(false);
    expect(isAudioDiff(undefined)).toBe(false);

    expect(isVideoDiff(demoVideoDiff)).toBe(true);
    expect(isVideoDiff(demoAudioDiff)).toBe(false);
    expect(isVideoDiff(undefined)).toBe(false);
  });
});

describe('audio diff', () => {
  it('degrades outside a working-copy context', () => {
    const view = render(<AudioDiff diff={demoAudioDiff} />);
    expect(view.getByText('Audio preview unavailable')).toBeTruthy();
  });

  it('renders a Deleted/Added card header with a play control', async () => {
    const view = render(<AudioDiff diff={demoAudioDiff} context={workingContext} />);
    expect(await view.findByText('Deleted')).toBeTruthy();
    expect(view.getByText('Added')).toBeTruthy();
    expect(await view.findAllByRole('slider')).toHaveLength(2);
  });
});

describe('video diff', () => {
  it('degrades outside a working-copy context', () => {
    const view = render(<VideoDiff diff={demoVideoDiff} />);
    expect(view.getByText('Video preview unavailable')).toBeTruthy();
  });

  it('renders a Deleted/Added card header with a play control', async () => {
    const view = render(<VideoDiff diff={demoVideoDiff} context={workingContext} />);
    expect(await view.findByText('Deleted')).toBeTruthy();
    expect(view.getByText('Added')).toBeTruthy();
    expect(await view.findAllByRole('slider')).toHaveLength(2);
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
