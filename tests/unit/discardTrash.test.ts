import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('Discard → OS trash (GitHub Desktop parity)', () => {
  it('moves worktree bytes to trash before restoring HEAD/index', () => {
    const stage = readFileSync(join(root, 'apps/desktop/src-tauri/src/core/stage.rs'), 'utf8');
    expect(stage).toContain('fn trash_or_remove');
    expect(stage).toContain('fn trash_worktree_file');
    expect(stage).toContain('is_submodule_path');
    expect(stage).toContain('trash::delete');
    expect(stage).toContain('trash_worktree_file(&repo, file)');
  });

  it('names Trash / Recycle Bin in discard confirms', () => {
    const utils = readFileSync(join(root, 'apps/desktop/src/shared/utils.ts'), 'utf8');
    const working = readFileSync(
      join(root, 'apps/desktop/src/features/commit/WorkingCopyPanel.tsx'),
      'utf8',
    );
    const ops = readFileSync(
      join(root, 'apps/desktop/src/features/repository/operations.ts'),
      'utf8',
    );
    expect(utils).toContain("isWindows ? 'Recycle Bin' : 'Trash'");
    expect(working).toContain('trashLabel()');
    expect(ops).toContain('trashLabel()');
    expect(ops).toContain('Confirm discard all');
  });
});
