import { describe, expect, it } from 'bun:test';
import { canBlameWorkingCopy } from '@angkorgit/core';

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
