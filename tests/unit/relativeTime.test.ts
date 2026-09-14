import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/components/RelativeTime.tsx'),
  'utf8',
);

describe('RelativeTime', () => {
  it('locks JetBrains Mono inline so caller className cannot override', () => {
    expect(src).toContain('fontFamily: \'"JetBrains Mono", monospace\'');
  });
});
