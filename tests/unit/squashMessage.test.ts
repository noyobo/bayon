import { describe, expect, it } from 'bun:test';
import { bodyWithoutCoAuthors, getSquashedCommitDescription } from '@angkorgit/core';

describe('bodyWithoutCoAuthors', () => {
  it('strips trailing Co-authored-by lines', () => {
    expect(bodyWithoutCoAuthors('Fixes the bug.\n\nCo-authored-by: Ada <ada@example.com>\n')).toBe(
      'Fixes the bug.',
    );
  });
});

describe('getSquashedCommitDescription', () => {
  it('matches Desktop: onto body then other full messages', () => {
    const onto = { summary: 'onto', body: 'onto body' };
    const others = [
      { summary: 'a', body: 'a body' },
      { summary: 'b', body: '' },
    ];
    expect(getSquashedCommitDescription(others, onto)).toBe('onto body\n\na\n\na body\n\nb');
  });

  it('uses squashOnto summary only in the dialog summary field, not the description', () => {
    const onto = { summary: 'release', body: '' };
    const others = [{ summary: 'fix', body: 'details' }];
    expect(getSquashedCommitDescription(others, onto)).toBe('fix\n\ndetails');
  });
});
