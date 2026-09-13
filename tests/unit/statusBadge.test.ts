import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('StatusBadge', () => {
  it('is a fixed-size circle for A M D R !', () => {
    const src = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/components/StatusBadge.tsx'),
      'utf8',
    );
    expect(src).toContain('size-4');
    expect(src).toContain('p-0');
    expect(src).toContain("mark: 'A'");
    expect(src).toContain("mark: 'M'");
    expect(src).toContain("mark: 'D'");
    expect(src).toContain("mark: 'R'");
    expect(src).toContain("mark: '!'");
  });

  it('is what file rows use instead of a free-sized Badge', () => {
    const root = join(import.meta.dir, '../../apps/desktop/src');
    for (const file of [
      'features/commit/WorkingCopyPanel.tsx',
      'features/inspector/CommitDetails.tsx',
      'features/diff/RangeDiffPanel.tsx',
    ]) {
      expect(readFileSync(join(root, file), 'utf8')).toContain('<StatusBadge');
    }
  });
});
