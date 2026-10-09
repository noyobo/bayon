import { beforeAll, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileTypeIconId, loadFileTypeManifest } from '../../apps/desktop/src/shared/fileTypeIcon';

beforeAll(() => loadFileTypeManifest());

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
  it('pairs icon + path via FileLabel on file views; lists keep FileListRow', () => {
    const root = join(import.meta.dir, '../../apps/desktop/src');
    const labeled = [
      'features/file-view/FileViewHeader.tsx',
      'features/blame/BlamePanel.tsx',
      'features/history/FileHistoryPanel.tsx',
      'features/conflicts/ConflictResolver.tsx',
    ];
    for (const file of labeled) {
      const source = readFileSync(join(root, file), 'utf8');
      expect(
        source.includes('<FileLabel') ||
          source.includes('<FileViewIdentity') ||
          source.includes('<FileViewHeader'),
      ).toBe(true);
    }
    const lists = [
      'features/commit/WorkingCopyPanel.tsx',
      'features/inspector/CommitDetails.tsx',
      'features/diff/RangeDiffPanel.tsx',
    ];
    for (const file of lists) {
      const src = readFileSync(join(root, file), 'utf8');
      expect(src.includes('<FileListRow') || src.includes('<FileTypeIcon')).toBe(true);
    }
    const menus = ['features/commit/WorkingCopyPanel.tsx', 'features/inspector/CommitDetails.tsx'];
    for (const file of menus) {
      expect(readFileSync(join(root, file), 'utf8')).toContain('<FileMenuLabel');
    }
    const label = readFileSync(join(root, 'components/FileMenuLabel.tsx'), 'utf8');
    expect(label).toContain('export function FileLabel');
    expect(label).toContain('<FileTypeIcon path={path}');
    expect(label).toContain('FilePathLabel');
    expect(label).toContain('DropdownMenuSubject');
    const blame = readFileSync(join(root, 'features/blame/BlamePanel.tsx'), 'utf8');
    expect(blame).toContain('UserRoundSearch');
    expect(blame).toContain('<FileViewHeader');
    expect(readFileSync(join(root, 'features/file-view/FileViewIdentity.tsx'), 'utf8')).toContain(
      '<FileLabel',
    );
  });
});
