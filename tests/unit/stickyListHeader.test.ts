import { describe, expect, it } from 'bun:test';
import {
  stickyGlassClass,
  stickyListScrollPt,
} from '../../apps/desktop/src/components/StickyListHeader';

describe('stickyListScrollPt', () => {
  it('pads for a pane header, or pane + group when grouped', () => {
    expect(stickyListScrollPt()).toBe('scroll-pt-9');
    expect(stickyListScrollPt(false)).toBe('scroll-pt-9');
    expect(stickyListScrollPt(true)).toBe('scroll-pt-16');
  });
});

describe('stickyGlassClass', () => {
  it('matches the Graph WIP frosted plate', () => {
    expect(stickyGlassClass).toBe('bg-chrome-glass-95 backdrop-blur-sticky');
  });
});
