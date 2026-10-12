import { describe, expect, it } from 'bun:test';
import {
  amendHasWork,
  commitButtonHint,
  commitInclusionState,
  commitNeedsSelection,
  joinCommitMessage,
  splitCommitMessage,
} from '@bayon/core';

describe('commitNeedsSelection', () => {
  const ordinary = { stagedCount: 0, amend: false, isMerge: false, allowEmpty: false };

  it('requires changes for an ordinary commit but preserves explicit exceptions', () => {
    expect(commitNeedsSelection(ordinary)).toBe(true);
    expect(commitNeedsSelection({ ...ordinary, stagedCount: 1 })).toBe(false);
    expect(commitNeedsSelection({ ...ordinary, allowEmpty: true })).toBe(false);
    expect(commitNeedsSelection({ ...ordinary, amend: true })).toBe(false);
    expect(commitNeedsSelection({ ...ordinary, isMerge: true })).toBe(false);
  });
});

describe('commitInclusionState', () => {
  const file = (staged: string | null, unstaged: string | null) => ({ staged, unstaged });

  it('links file and folder selection through checked, unchecked, and mixed states', () => {
    expect(commitInclusionState([])).toBe(false);
    expect(commitInclusionState([file(null, 'modified')])).toBe(false);
    expect(commitInclusionState([file('modified', null)])).toBe(true);
    expect(commitInclusionState([file('modified', 'modified')])).toBe('indeterminate');
    expect(commitInclusionState([file('modified', null), file(null, 'untracked')])).toBe(
      'indeterminate',
    );
  });
});

describe('splitCommitMessage', () => {
  it('separates the summary from a body after a blank line', () => {
    expect(splitCommitMessage('feat: add worktrees\n\nList, create and remove.\n')).toEqual({
      summary: 'feat: add worktrees',
      body: 'List, create and remove.\n',
    });
  });

  it('treats a second line without a blank line as body', () => {
    expect(splitCommitMessage('summary\nbody line')).toEqual({
      summary: 'summary',
      body: 'body line',
    });
  });

  it('keeps a single line as summary only', () => {
    expect(splitCommitMessage('just a summary')).toEqual({ summary: 'just a summary', body: '' });
    expect(splitCommitMessage('')).toEqual({ summary: '', body: '' });
  });

  it('normalizes Windows line endings', () => {
    expect(splitCommitMessage('a\r\n\r\nb\r\nc')).toEqual({ summary: 'a', body: 'b\nc' });
  });
});

describe('joinCommitMessage', () => {
  it('writes git-style summary, blank line, body', () => {
    expect(joinCommitMessage('summary', 'body')).toBe('summary\n\nbody');
  });

  it('omits the blank line when there is no body', () => {
    expect(joinCommitMessage('summary', '')).toBe('summary');
  });

  it('never lets a newline into the summary line', () => {
    expect(joinCommitMessage('one\ntwo', 'body')).toBe('one two\n\nbody');
  });

  it('round-trips through split', () => {
    const message = 'fix(ui): wrap paths\n\nLong paths bled out of dialogs.\n\nFixes #2';
    const parts = splitCommitMessage(message);
    expect(joinCommitMessage(parts.summary, parts.body)).toBe(message);
  });
});

describe('amendHasWork', () => {
  it('needs staged files or a message that differs from HEAD', () => {
    expect(amendHasWork('', 'feat: tip', 0)).toBe(false);
    expect(amendHasWork('feat: tip', 'feat: tip', 0)).toBe(false);
    expect(amendHasWork('feat: tip', 'feat: tip', 1)).toBe(true);
    expect(amendHasWork('feat: other', 'feat: tip', 0)).toBe(true);
    expect(amendHasWork('', null, 0)).toBe(false);
    expect(amendHasWork('feat: tip', null, 0)).toBe(true);
  });
});

describe('commitButtonHint', () => {
  const base = {
    committing: false,
    summary: '',
    amend: false,
    amendReady: false,
    stagedCount: 0,
    isMerge: false,
  };

  it('asks to select files when none are included (even with an empty message)', () => {
    expect(commitButtonHint(base)).toBe('Select files to commit');
    expect(commitButtonHint({ ...base, summary: 'feat: done' })).toBe('Select files to commit');
  });

  it('asks for a message only after something is staged', () => {
    expect(commitButtonHint({ ...base, stagedCount: 1 })).toBe('Enter a commit message');
  });

  it('explains amend when it would not change HEAD', () => {
    expect(
      commitButtonHint({
        ...base,
        amend: true,
        amendReady: false,
        summary: 'feat: tip',
      }),
    ).toBe('Select files or edit the message to amend');
  });

  it('names the ready action', () => {
    expect(commitButtonHint({ ...base, summary: 'feat: done', stagedCount: 2 })).toBe(
      'Commit selected changes',
    );
    expect(
      commitButtonHint({
        ...base,
        amend: true,
        amendReady: true,
        summary: 'feat: tip',
        stagedCount: 1,
      }),
    ).toBe('Amend the tip commit');
    expect(commitButtonHint({ ...base, summary: 'Merge branch', isMerge: true })).toBe(
      'Complete the merge',
    );
  });

  it('names an explicitly requested empty commit', () => {
    expect(commitButtonHint({ ...base, summary: 'chore: trigger release', allowEmpty: true })).toBe(
      'Create empty commit',
    );
  });

  it('blocks commit while conflicts remain', () => {
    expect(
      commitButtonHint({ ...base, summary: 'Merge branch', isMerge: true, hasConflicts: true }),
    ).toBe('Resolve conflicts before committing');
  });
});
