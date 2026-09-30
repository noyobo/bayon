import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

/**
 * Seam lock for Diff stage gates and shared viewer wiring.
 *
 * Combination coverage lives in the workflow (mode axes), not an N×M matrix.
 * Pins: whole-file is paint not a stage lock; ignoreWhitespace may disable
 * stage and must say so; virtual layout needs scrollRef (MultiDiff/History).
 */
const read = (rel: string) =>
  readFileSync(new URL(`../../apps/desktop/src/features/diff/${rel}`, import.meta.url), 'utf8');

describe('DiffPanel stage gates', () => {
  const panel = read('DiffPanel.tsx');

  it('does not clear hunkStage or line stage when fullFileDiff is on', () => {
    expect(panel).toMatch(/if \(!isWorkingCopy \|\| ignoreWhitespace\) return undefined;/);
    expect(panel).not.toMatch(/fullFileDiff \|\| ignoreWhitespace/);
    expect(panel).toMatch(
      /isWorkingCopy &&\s*!ignoreWhitespace &&\s*lineMenu\.info\.line\.kind !== 'context'/,
    );
    expect(panel).toContain('applyOriginalHunkIndex');
  });

  it('keeps ignoreWhitespace as an explicit stage lock with a tip that says why', () => {
    expect(panel).toContain('ignoreWhitespace');
    const options = read('DiffOptionsToolbar.tsx');
    expect(options).toContain('Line and hunk stage are off while whitespace is hidden.');
  });
});

describe('DiffViewer wrap × scrollRef', () => {
  it('keeps wrap on the virtual path when scrollRef is present', () => {
    const viewer = read('DiffViewer.tsx');
    expect(viewer).toContain('if (scrollRef)');
    expect(viewer).not.toContain('if (!wrap && scrollRef)');
  });
});

describe('File History shares Diff paint axes', () => {
  it('uses DiffOptionsToolbar and passes scrollRef to DiffViewer', () => {
    const history = readFileSync(
      new URL('../../apps/desktop/src/features/history/FileHistoryPanel.tsx', import.meta.url),
      'utf8',
    );
    expect(history).toContain('<DiffOptionsToolbar');
    expect(history).toContain('scrollRef={scrollRef}');
    expect(history).toContain('assembleCommitPaint');
    expect(history).not.toContain('DiffViewToggle');
  });
});
