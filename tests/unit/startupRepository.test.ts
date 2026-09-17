import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecentRepository } from '@angkorgit/core';
import { startupRepositoryPath } from '../../apps/desktop/src/features/repository/store';

const recents: RecentRepository[] = [
  { path: '/repos/current', name: 'current', lastOpenedAt: 3 },
  { path: '/repos/other', name: 'other', lastOpenedAt: 2 },
  { path: '/repos/old', name: 'old', lastOpenedAt: 1 },
];

describe('startupRepositoryPath', () => {
  it('restores the most recently active tab', () => {
    expect(startupRepositoryPath(recents, ['/repos/old', '/repos/current'])).toBe('/repos/current');
  });

  it('does not reopen a repository after the workspace tabs were closed', () => {
    expect(startupRepositoryPath(recents, [])).toBeNull();
  });

  it('ignores recent repositories outside the previous workspace', () => {
    expect(startupRepositoryPath(recents, ['/repos/missing'])).toBeNull();
  });

  it('keeps Welcome hidden until startup restoration finishes', () => {
    const app = readFileSync(join(import.meta.dir, '../../apps/desktop/src/app/App.tsx'), 'utf8');

    expect(app).toContain('if (!startupReady)');
    expect(app).toContain('setStartupReady(true)');
    expect(app.indexOf('if (!startupReady)')).toBeLessThan(app.indexOf('<Routes>'));
  });
});
