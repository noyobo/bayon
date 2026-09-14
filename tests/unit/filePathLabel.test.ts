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
  it('exposes the full path to AT and hides the truncated visual', () => {
    const label = readFileSync(join(desktop, 'components/FilePathLabel.tsx'), 'utf8');
    expect(label).toContain('truncateMiddle');
    expect(label).toContain('text-faint');
    expect(label).toContain('dirname(path)');
    expect(label).toContain('forwardRef');
    expect(label).toContain('sr-only');
    expect(label).toContain('aria-hidden');
    expect(label).not.toContain('title={path}');

    const row = readFileSync(join(desktop, 'components/FileListRow.tsx'), 'utf8');
    expect(row).toContain('aria-label={path}');
    expect(row).toContain('FilePathLabel');

    for (const rel of [
      'features/diff/DiffPanel.tsx',
      'features/blame/BlamePanel.tsx',
      'features/conflicts/ConflictResolver.tsx',
      'features/repository/RepoDialogs.tsx',
    ]) {
      const src = readFileSync(join(desktop, rel), 'utf8');
      expect(src).toContain('FilePathLabel');
      expect(src).toContain('Hint');
    }
  });

  it('Range Diff sorts by path like other file lists', () => {
    expect(readFileSync(join(desktop, 'features/diff/RangeDiffPanel.tsx'), 'utf8')).toContain(
      'sortFilesByPath',
    );
  });
});
