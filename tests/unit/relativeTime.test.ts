import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/components/RelativeTime.tsx'),
  'utf8',
);

describe('RelativeTime', () => {
  it('stays on Inter with tabular-nums (ADR 0010)', () => {
    expect(src).toContain('tabular-nums');
    expect(src).not.toContain('JetBrains');
    expect(src).not.toContain('fontFamily');
  });

  it('equal-width Graph column sizes to COMPACT_TIME_WIDTH_SAMPLES', () => {
    expect(src).toContain('COMPACT_TIME_WIDTH_SAMPLES');
    expect(src).toContain('equalWidth');
    expect(src).toContain('inline-grid');
  });
});
