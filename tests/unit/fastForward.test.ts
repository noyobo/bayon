import { describe, expect, it } from 'bun:test';
import { canFastForwardAheadBehind } from '@angkorgit/core';
import { demoMergeCanFastForward } from '../../apps/desktop/src/core/demo';

describe('canFastForwardAheadBehind', () => {
  it('matches merge_can_ff: behind only', () => {
    expect(canFastForwardAheadBehind(0, 3)).toBe(true);
    expect(canFastForwardAheadBehind(0, 0)).toBe(false);
    expect(canFastForwardAheadBehind(1, 2)).toBe(false);
    expect(canFastForwardAheadBehind(2, 0)).toBe(false);
  });
});

describe('demoMergeCanFastForward', () => {
  it('allows develop ← origin/develop when local tip is an ancestor', () => {
    expect(demoMergeCanFastForward('develop', 'origin/develop')).toBe(true);
  });

  it('refuses the same ref and diverged tips', () => {
    expect(demoMergeCanFastForward('main', 'main')).toBe(false);
    expect(demoMergeCanFastForward('main', 'origin/main')).toBe(false);
  });
});
