import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

/**
 * Seam lock for DiffPanel stage gates.
 *
 * Combination coverage lives in the workflow (mode axes), not an N×M matrix.
 * This file only pins the product rule that bit us: whole-file is paint, not a
 * stage lock. ignoreWhitespace may still disable stage — that stays explicit.
 */
describe('DiffPanel stage gates', () => {
  const panel = readFileSync(
    new URL('../../apps/desktop/src/features/diff/DiffPanel.tsx', import.meta.url),
    'utf8',
  );

  it('does not clear hunkStage or line stage when fullFileDiff is on', () => {
    expect(panel).toMatch(/if \(!isWorkingCopy \|\| ignoreWhitespace\) return undefined;/);
    expect(panel).not.toMatch(/fullFileDiff \|\| ignoreWhitespace/);
    expect(panel).toMatch(
      /isWorkingCopy &&\s*!ignoreWhitespace &&\s*lineMenu\.info\.line\.kind !== 'context'/,
    );
    expect(panel).toContain('applyOriginalHunkIndex');
  });
});
