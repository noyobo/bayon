import { describe, expect, it } from 'bun:test';
import { blameEmptyReason, canBlameWorkingCopy } from '@angkorgit/core';

describe('canBlameWorkingCopy', () => {
  it('allows files that already have history', () => {
    expect(canBlameWorkingCopy({ staged: 'modified', unstaged: null })).toBe(true);
    expect(canBlameWorkingCopy({ staged: null, unstaged: 'modified' })).toBe(true);
    expect(canBlameWorkingCopy({ staged: 'modified', unstaged: 'modified' })).toBe(true);
    expect(canBlameWorkingCopy({ staged: 'deleted', unstaged: null })).toBe(true);
    expect(canBlameWorkingCopy({ staged: 'renamed', unstaged: null })).toBe(true);
    expect(canBlameWorkingCopy({ staged: null, unstaged: 'untracked', origPath: 'old.txt' })).toBe(
      true,
    );
  });

  it('refuses a brand-new path that never existed on HEAD', () => {
    expect(canBlameWorkingCopy({ staged: 'new', unstaged: null })).toBe(false);
    expect(canBlameWorkingCopy({ staged: null, unstaged: 'untracked' })).toBe(false);
  });
});

describe('blameEmptyReason', () => {
  it('stays empty for a brand-new working-copy path', () => {
    expect(blameEmptyReason({ staged: 'new', unstaged: null }, null)).toBe(
      'This file has never been committed.',
    );
    expect(blameEmptyReason({ staged: null, unstaged: 'untracked' }, null)).toBe(
      'This file has never been committed.',
    );
  });

  it('tries the engine for a commit rev or a file with history', () => {
    expect(blameEmptyReason({ staged: 'new', unstaged: null }, 'abc123')).toBeNull();
    expect(blameEmptyReason({ staged: 'modified', unstaged: null }, null)).toBeNull();
    expect(blameEmptyReason(undefined, null)).toBeNull();
  });
});
