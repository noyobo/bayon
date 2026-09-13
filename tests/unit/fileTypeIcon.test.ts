import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileTypeIconId } from '../../apps/desktop/src/shared/fileTypeIcon';

describe('fileTypeIconId', () => {
  it('prefers filename over extension', () => {
    expect(fileTypeIconId('apps/desktop/package.json')).toBe('nodejs');
  });

  it('matches extensionless names', () => {
    expect(fileTypeIconId('Dockerfile')).toBe('docker');
    expect(fileTypeIconId('Makefile')).toBe('makefile');
  });

  it('uses the longest extension first', () => {
    expect(fileTypeIconId('src/index.d.ts')).toBe('typescript-def');
    expect(fileTypeIconId('src/index.ts')).toBe('typescript');
  });

  it('follows the current path only', () => {
    expect(fileTypeIconId('src/app.tsx')).toBe('react_ts');
    expect(fileTypeIconId('crates/engine/src/lib.rs')).toBe('rust');
  });

  it('does not apply a framework pack', () => {
    expect(fileTypeIconId('src/app.component.ts')).toBe('typescript');
  });

  it('falls back to the generic file', () => {
    expect(fileTypeIconId('mystery.xyz')).toBe('file');
    expect(fileTypeIconId('')).toBe('file');
  });

  it('uses the light variant when the theme is light', () => {
    expect(fileTypeIconId('Cargo.toml', true)).toBe('toml_light');
    expect(fileTypeIconId('Cargo.toml', false)).toBe('toml');
  });
});

describe('File type icon chrome', () => {
  it('sits on file views and file lists, not as the Surface icon', () => {
    const root = join(import.meta.dir, '../../apps/desktop/src');
    const files = [
      'features/diff/DiffPanel.tsx',
      'features/blame/BlamePanel.tsx',
      'features/history/FileHistoryPanel.tsx',
      'features/commit/WorkingCopyPanel.tsx',
      'features/inspector/CommitDetails.tsx',
      'features/diff/RangeDiffPanel.tsx',
      'features/conflicts/ConflictResolver.tsx',
    ];
    for (const file of files) {
      const src = readFileSync(join(root, file), 'utf8');
      expect(src.includes('<FileTypeIcon') || src.includes('<FileListRow')).toBe(true);
    }
    const menus = [
      'features/diff/DiffPanel.tsx',
      'features/commit/WorkingCopyPanel.tsx',
      'features/inspector/CommitDetails.tsx',
    ];
    for (const file of menus) {
      expect(readFileSync(join(root, file), 'utf8')).toContain('<FileMenuLabel');
    }
    const label = readFileSync(join(root, 'components/FileMenuLabel.tsx'), 'utf8');
    expect(label).toContain('<FileTypeIcon path={path}');
    expect(label).toContain('scrollLeft');
    expect(label).toContain('from-surface-overlay');
    expect(label).toContain('DropdownMenuSeparator');
    const blame = readFileSync(join(root, 'features/blame/BlamePanel.tsx'), 'utf8');
    expect(blame).toContain('UserRoundSearch');
    expect(blame.indexOf('UserRoundSearch')).toBeLessThan(blame.indexOf('<FileTypeIcon'));
  });
});
