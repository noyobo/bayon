import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isNotFullyMergedError,
  unmergedConfirmRows,
} from '../../apps/desktop/src/features/repository/deleteBranches';

const root = join(import.meta.dir, '../..');

describe('isNotFullyMergedError', () => {
  it('matches the engine refuse message', () => {
    expect(
      isNotFullyMergedError(
        new Error("branch 'ai-dev' is not fully merged — use force delete if you're sure"),
      ),
    ).toBe(true);
  });

  it('rejects unrelated delete failures', () => {
    expect(isNotFullyMergedError(new Error("Cannot delete 'main' while it is checked out"))).toBe(
      false,
    );
  });
});

describe('unmergedConfirmRows', () => {
  it('pairs branch name with last tip change', () => {
    const now = 1_700_000_000;
    const rows = unmergedConfirmRows(
      ['ai-dev', 'ghost'],
      [
        { name: 'ai-dev', isRemote: false, targetTime: now - 3600 },
        { name: 'ghost', isRemote: false, targetTime: 0 },
      ],
      now,
    );
    expect(rows).toEqual([
      { name: 'ai-dev', meta: '1 hour ago' },
      { name: 'ghost', meta: undefined },
    ]);
  });
});

describe('deleteLocals force confirm', () => {
  it('asks once before force-deleting unmerged locals', () => {
    const source = readFileSync(
      join(root, 'apps/desktop/src/features/repository/deleteBranches.ts'),
      'utf8',
    );
    expect(source).toContain('confirmForceDeleteUnmerged');
    expect(source).toContain('forceDeleteUnmergedIfConfirmed');
    expect(source).toContain('unmergedConfirmRows');
    expect(source).toContain("confirmLabel: names.length === 1 ? 'Force delete'");
    expect(source).toContain('ipc.deleteBranch(path, name, false, force)');
    expect(source).toContain('DELETE_FAILURE_REASON.not_fully_merged');
    expect(source).toContain('runDeleteBatch');
    expect(source).toContain('reportDeleteOutcome');
  });
});
