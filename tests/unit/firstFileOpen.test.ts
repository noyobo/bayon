import { describe, expect, it } from 'bun:test';
import { firstFileOpenDecision } from '../../apps/desktop/src/features/ui/firstFileOpen';

describe('firstFileOpenDecision', () => {
  const base = {
    armed: true,
    listingCount: 3,
    subjectOwns: true,
    dockEmpty: true,
    repoSettled: true,
  };

  it('waits while provisional or the listing is missing', () => {
    expect(firstFileOpenDecision({ ...base, repoSettled: false })).toBe('wait');
    expect(firstFileOpenDecision({ ...base, listingCount: null })).toBe('wait');
    expect(firstFileOpenDecision({ ...base, armed: false })).toBe('wait');
  });

  it('disarms when another subject owns the dock or the list is empty', () => {
    expect(firstFileOpenDecision({ ...base, subjectOwns: false })).toBe('disarm');
    expect(firstFileOpenDecision({ ...base, dockEmpty: false })).toBe('disarm');
    expect(firstFileOpenDecision({ ...base, listingCount: 0 })).toBe('disarm');
  });

  it('working copy keeps the one-shot armed while the tree is clean', () => {
    // Empty is "working tree clean", not terminal: wait so the first change auto-opens.
    expect(firstFileOpenDecision({ ...base, listingCount: 0, emptyKeepsWaiting: true })).toBe(
      'wait',
    );
    // Another owner or a filled dock still disarms, even when clean.
    expect(
      firstFileOpenDecision({
        ...base,
        listingCount: 0,
        emptyKeepsWaiting: true,
        subjectOwns: false,
      }),
    ).toBe('disarm');
    expect(
      firstFileOpenDecision({
        ...base,
        listingCount: 0,
        emptyKeepsWaiting: true,
        dockEmpty: false,
      }),
    ).toBe('disarm');
  });

  it('opens once the tip settled and the first path is ready', () => {
    expect(firstFileOpenDecision(base)).toBe('open');
  });
});
