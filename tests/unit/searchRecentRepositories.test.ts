import { describe, expect, it } from 'bun:test';
import type { RecentRepository } from '@bayon/core';
import { demoRecents } from '../../apps/desktop/src/core/demo';
import { searchRecentRepositories } from '../../apps/desktop/src/features/repository/searchRecentRepositories';

const recents: RecentRepository[] = [
  { name: 'other-project', path: '/workspace/ang/other-project', lastOpenedAt: 60 },
  { name: 'my-ang-tools', path: '/repos/my-ang-tools', lastOpenedAt: 50 },
  { name: 'angular', path: '/repos/angular', lastOpenedAt: 40 },
  { name: 'angkorgit', path: '/repos/angkorgit', lastOpenedAt: 30 },
  { name: 'ang', path: '/repos/ang', lastOpenedAt: 20 },
  { name: 'bayon', path: '/repos/bayon', lastOpenedAt: 10 },
];

describe('welcome repository search', () => {
  it('demonstrates an older name match outranking a newer parent-path match', () => {
    const nameMatch = demoRecents.find((repo) => repo.name === 'angkorgit')!;
    const pathMatch = demoRecents.find((repo) => repo.path.includes('/ang/'))!;
    expect(pathMatch.lastOpenedAt).toBeGreaterThan(nameMatch.lastOpenedAt);
    const results = searchRecentRepositories(demoRecents, 'ang');
    expect(results.indexOf(nameMatch)).toBeLessThan(results.indexOf(pathMatch));
  });

  it('prioritizes name relevance over recency and keeps recency within each level', () => {
    expect(searchRecentRepositories(recents, 'ang').map((repo) => repo.name)).toEqual([
      'ang',
      'angular',
      'angkorgit',
      'my-ang-tools',
      'other-project',
    ]);
  });

  it('ignores case and surrounding whitespace for names and paths', () => {
    expect(searchRecentRepositories(recents, ' ANG ')).toEqual(
      searchRecentRepositories(recents, 'ang'),
    );
    expect(searchRecentRepositories(recents, ' WORKSPACE/ANG ')).toEqual([recents[0]]);
  });

  it('restores the original list for an empty query without mutating it', () => {
    const original = [...recents];
    searchRecentRepositories(recents, 'ang');
    expect(recents).toEqual(original);
    expect(searchRecentRepositories(recents, '  ')).toBe(recents);
    expect(searchRecentRepositories(recents, 'missing')).toEqual([]);
  });
});
