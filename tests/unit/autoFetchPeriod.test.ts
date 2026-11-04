import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { autoFetchPeriodLabel } from '@/shared/utils';
import { sliceBetween } from '../sourceOrder';

describe('autoFetchPeriodLabel', () => {
  it('is null when auto-fetch is off', () => {
    expect(autoFetchPeriodLabel(0)).toBeNull();
    expect(autoFetchPeriodLabel(-1)).toBeNull();
  });

  it('uses every minute for 1, minutes for the rest', () => {
    expect(autoFetchPeriodLabel(1)).toBe('Auto-fetch every minute');
    expect(autoFetchPeriodLabel(5)).toBe('Auto-fetch every 5 minutes');
    expect(autoFetchPeriodLabel(15)).toBe('Auto-fetch every 15 minutes');
  });
});

describe('last-fetched wiring', () => {
  it('ipc fetch and pull mark the repo after a successful call', () => {
    const src = readFileSync(join(__dirname, '../../apps/desktop/src/core/ipc.ts'), 'utf8');
    expect(src).toContain('noteFetched(path)');
    expect(src.match(/noteFetched\(path\)/g)?.length).toBe(2);
    expect(src).toContain('markFetched(path)');
  });

  it('auto-fetch tries every remote and records partial failures', () => {
    const page = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/repository/RepositoryPage.tsx'),
      'utf8',
    );
    expect(page).toContain('fetchRemotes(remoteNames');
    expect(page).toContain('setFetchFailures(result.failed.map');
    const bar = readFileSync(
      join(__dirname, '../../apps/desktop/src/components/StatusBar.tsx'),
      'utf8',
    );
    expect(bar).toContain('Fetch incomplete');
    expect(bar).toContain('data-fetch-status');
  });

  it('auto-fetch runs outside the manual network-operation lock', () => {
    const page = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/repository/RepositoryPage.tsx'),
      'utf8',
    );
    // A background auto-fetch must not claim the per-repository guard, so a
    // manual pull is never rejected with "Auto fetch is already in progress".
    expect(page).not.toContain("serializeNetworkOperation(repoPath, 'Auto fetch'");
    const ops = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/repository/operations.ts'),
      'utf8',
    );
    // Manual push/pull/fetch/sync still share the guard (index/HEAD work).
    expect(ops).toContain('serializeNetworkOperation');
  });

  it('repo store keeps lastFetchedAt across close so tab switches stay stale-aware', () => {
    const src = readFileSync(
      join(__dirname, '../../apps/desktop/src/features/repository/store.ts'),
      'utf8',
    );
    expect(src).toContain('lastFetchedAt: Record<string, number>');
    expect(src).toContain('markFetched:');
    // Scope to the action body: `close: () =>` also names the interface field above.
    const close = sliceBetween(src, 'close: () =>\n    set({', '  refresh: async');
    expect(close).not.toContain('lastFetchedAt');
  });
});
