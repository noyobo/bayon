import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { truncateMiddle } from '@angkorgit/core';

const desktop = join(import.meta.dir, '../../apps/desktop/src');

describe('truncateMiddle', () => {
  it('leaves short strings alone and middle-ellipses long ones', () => {
    expect(truncateMiddle('abcdef', 10)).toBe('abcdef');
    expect(truncateMiddle('abcdefghij', 7)).toBe('ab...ij');
    expect(truncateMiddle('apps/desktop/src/components/', 16)).toBe('apps/de...nents/');
  });

  it('handles tiny budgets without throwing', () => {
    expect(truncateMiddle('abcdef', 0)).toBe('');
    expect(truncateMiddle('abcdef', 3)).toBe('abc');
  });
});

describe('FilePathLabel (#80)', () => {
  it('is the shared path primitive for list rows and path bars', () => {
    const label = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    expect(label).toContain('truncateMiddle');
    expect(label).toContain('text-faint');
    expect(label).toContain('dirname(path)');

    for (const rel of [
      'components/FileListRow.tsx',
      'features/diff/DiffPanel.tsx',
      'features/blame/BlamePanel.tsx',
      'features/conflicts/ConflictResolver.tsx',
      'features/repository/RepoDialogs.tsx',
    ]) {
      expect(readFileSync(join(desktop, rel), 'utf8')).toContain('FilePathLabel');
    }
  });

  it('Range Diff sorts by path like other file lists', () => {
    expect(readFileSync(join(desktop, 'features/diff/RangeDiffPanel.tsx'), 'utf8')).toContain(
      'sortFilesByPath',
    );
  });
});
