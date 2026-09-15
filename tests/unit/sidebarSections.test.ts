import { describe, expect, it } from 'bun:test';
import {
  sidebarCanCollapse,
  sidebarSectionDefaults,
} from '../../apps/desktop/src/features/sidebar/sidebarSections';

describe('sidebarSectionDefaults', () => {
  it('opens remotes and tags only in preview when unset', () => {
    expect(sidebarSectionDefaults(false, false)).toMatchObject({
      remotes: false,
      tags: false,
      stashes: false,
    });
    expect(sidebarSectionDefaults(true, true)).toMatchObject({
      remotes: true,
      tags: true,
      stashes: true,
      branches: true,
    });
  });
});

describe('sidebarCanCollapse', () => {
  it('collapses when a section or folder is open', () => {
    expect(sidebarCanCollapse(true, 0)).toBe(true);
    expect(sidebarCanCollapse(false, 2)).toBe(true);
    expect(sidebarCanCollapse(false, 0)).toBe(false);
  });
});
