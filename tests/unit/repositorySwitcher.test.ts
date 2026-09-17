import { describe, expect, it } from 'bun:test';
import { replaceRepoTabPaths } from '../../apps/desktop/src/features/ui/repoTabs';

describe('repository switcher tabs', () => {
  it('replaces the active tab in place', () => {
    expect(
      replaceRepoTabPaths(['/repos/a', '/repos/b', '/repos/c'], '/repos/b', '/repos/d'),
    ).toEqual(['/repos/a', '/repos/d', '/repos/c']);
  });

  it('moves an already-open repository into the replaced slot without duplicates', () => {
    expect(
      replaceRepoTabPaths(['/repos/a', '/repos/b', '/repos/c'], '/repos/b', '/repos/c'),
    ).toEqual(['/repos/a', '/repos/c']);
  });
});
