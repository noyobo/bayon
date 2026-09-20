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
