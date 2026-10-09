import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  clampMove,
  closeOtherRepoTabs,
  closeTabsToTheRight,
  dropRepoTab,
  missingRepoTabs,
  missingRepoTabsNotice,
  pinPath,
  replaceRepoTabPaths,
  unpinPath,
} from '../../apps/desktop/src/features/ui/repoTabs';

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

describe('pinned repo tabs', () => {
  it('moves a pin to the left group and keeps unpinned order', () => {
    expect(pinPath(['/a', '/b', '/c'], [], '/c')).toEqual({
      repoTabs: ['/c', '/a', '/b'],
      pinnedTabs: ['/c'],
    });
  });

  it('unpins back to the first free slot without shuffling the rest', () => {
    expect(unpinPath(['/c', '/a', '/b'], ['/c'], '/c')).toEqual({
      repoTabs: ['/c', '/a', '/b'],
      pinnedTabs: [],
    });
  });

  it('refuses a drag that would mix pinned and free tabs', () => {
    expect(clampMove(['/p', '/a', '/b'], ['/p'], '/a', '/p')).toEqual(['/p', '/a', '/b']);
    expect(clampMove(['/p', '/q', '/a'], ['/p', '/q'], '/q', '/p')).toEqual(['/q', '/p', '/a']);
    expect(clampMove(['/p', '/a', '/b'], ['/p'], '/b', '/a')).toEqual(['/p', '/b', '/a']);
  });

  it('close-others keeps the clicked tab and every pin', () => {
    expect(closeOtherRepoTabs(['/p', '/a', '/b', '/c'], ['/p'], '/b')).toEqual({
      repoTabs: ['/p', '/b'],
      pinnedTabs: ['/p'],
    });
    expect(closeOtherRepoTabs(['/a'], [], '/a')).toEqual({
      repoTabs: ['/a'],
      pinnedTabs: [],
    });
  });

  it('close-to-the-right drops free tabs after the click and keeps pins', () => {
    expect(closeTabsToTheRight(['/p', '/a', '/b', '/c'], ['/p'], '/a')).toEqual({
      repoTabs: ['/p', '/a'],
      pinnedTabs: ['/p'],
    });
    expect(closeTabsToTheRight(['/p', '/q', '/a'], ['/p', '/q'], '/p')).toEqual({
      repoTabs: ['/p', '/q'],
      pinnedTabs: ['/p', '/q'],
    });
  });

  it('drops a closed tab from both lists', () => {
    expect(dropRepoTab(['/p', '/a', '/b'], ['/p'], '/p')).toEqual({
      repoTabs: ['/a', '/b'],
      pinnedTabs: [],
    });
  });

  it('persists pinnedTabs with the rest of the UI store', () => {
    const store = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/ui/store.ts'),
      'utf8',
    );
    expect(store).toContain('pinnedTabs: state.pinnedTabs');
    expect(store).toContain('pinTab:');
    expect(store).toContain('unpinTab:');
  });
});

describe('missing repository tabs', () => {
  it('closes all missing folders, including the active folder, but keeps unchecked tabs', () => {
    expect(
      missingRepoTabs(['/active', '/existing', '/missing', '/unchecked'], [false, true, false]),
    ).toEqual(['/active', '/missing']);
  });

  it('names every closed repository in the notice', () => {
    expect(missingRepoTabsNotice(['/repos/bayon'])).toContain('bayon');
    const notice = missingRepoTabsNotice(['/repos/bayon', 'C:\\repos\\temple']);
    expect(notice).toContain('bayon');
    expect(notice).toContain('temple');
  });
});
