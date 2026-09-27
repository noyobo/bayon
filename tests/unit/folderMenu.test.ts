import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileMenuItemDisabled } from '../../apps/desktop/src/features/file-actions/fileMenu';

const read = (rel: string) =>
  readFileSync(join(import.meta.dir, '../../apps/desktop/src', rel), 'utf8');

describe('fileMenuItemDisabled', () => {
  it('disables file-only actions on a directory row and leaves the rest', () => {
    const fileOnly = [
      'blame',
      'history',
      'edit',
      'remote',
      'ignore-file',
      'ignore-extension',
    ] as const;
    for (const action of fileOnly) {
      expect(fileMenuItemDisabled(action, true)).toBe(true);
      expect(fileMenuItemDisabled(action, false)).toBe(false);
    }
  });

  it('keeps an unrelated disable, including on a file row', () => {
    expect(fileMenuItemDisabled('blame', false, true)).toBe(true);
    expect(fileMenuItemDisabled('remote', true, false)).toBe(true);
    expect(fileMenuItemDisabled('ignore-file', false, true)).toBe(true);
  });

  it('wires the directory row in Working Copy and commit files', () => {
    const working = read('features/commit/WorkingCopyPanel.tsx');
    const details = read('features/inspector/CommitDetails.tsx');
    for (const src of [working, details]) {
      expect(src).toContain('onFolderContextMenu');
    }
    expect(working).toContain('gitignoreFolderMenu');
    expect(working).toContain("fileMenuItemDisabled('edit', menuFolder, menuMany)");
    expect(working).toContain("'ignore-file'");
    expect(working).toContain('menuFolder || menuMany');
    expect(working).toContain('!ignoreMenu.enabled');
    expect(details).toContain('collectFolderItems');
  });
});
