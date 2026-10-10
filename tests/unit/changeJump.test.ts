import { describe, expect, it } from 'bun:test';
import { nextChangeIndex } from '../../apps/desktop/src/features/diff/model/changeJump';

describe('nextChangeIndex', () => {
  it('lands on the first change from before the list and stops at the ends', () => {
    expect(nextChangeIndex(-1, 1, 3)).toBe(0);
    expect(nextChangeIndex(-1, -1, 3)).toBeNull();
    expect(nextChangeIndex(0, 1, 3)).toBe(1);
    expect(nextChangeIndex(2, 1, 3)).toBeNull();
    expect(nextChangeIndex(2, -1, 3)).toBe(1);
    expect(nextChangeIndex(0, -1, 3)).toBeNull();
  });

  it('does nothing when there are no changes', () => {
    expect(nextChangeIndex(-1, 1, 0)).toBeNull();
    expect(nextChangeIndex(0, 1, 0)).toBeNull();
  });
});
