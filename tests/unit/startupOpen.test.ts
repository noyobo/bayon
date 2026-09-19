import { describe, expect, it } from 'bun:test';
import { resolveStartupOpen } from '../../apps/desktop/src/app/startupOpen';

describe('resolveStartupOpen', () => {
  it('starts the tip open before discovery finishes', async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const opened = resolveStartupOpen({
      openRepository: async (path) => {
        order.push(`open:${path}`);
        return true;
      },
      loadRecents: async () => {
        await gate;
        order.push('recents-done');
      },
      cliPendingOpen: async () => null,
      provisionalPath: () => '/tip',
      recents: () => [],
      repoTabs: () => [],
    });
    await Promise.resolve();
    expect(order).toEqual(['open:/tip']);
    release();
    const result = await opened;
    expect(result.kind).toBe('repo');
    if (result.kind === 'repo') {
      expect(result.path).toBe('/tip');
      await result.opened;
    }
    expect(order).toContain('recents-done');
  });

  it('lets CLI open win when it names another path', async () => {
    const opens: string[] = [];
    const result = await resolveStartupOpen({
      openRepository: async (path) => {
        opens.push(path);
        return true;
      },
      loadRecents: async () => undefined,
      cliPendingOpen: async () => ({ kind: 'open', path: '/cli' }),
      provisionalPath: () => '/tip',
      recents: () => [],
      repoTabs: () => [],
    });
    expect(result.kind).toBe('repo');
    if (result.kind === 'repo') {
      expect(result.path).toBe('/cli');
      await result.opened;
    }
    expect(opens).toEqual(['/tip', '/cli']);
  });

  it('falls back to startupRepositoryPath when there is no stamp', async () => {
    const result = await resolveStartupOpen({
      openRepository: async () => true,
      loadRecents: async () => undefined,
      cliPendingOpen: async () => null,
      provisionalPath: () => null,
      recents: () => [{ path: '/from-recents', name: 'r', lastOpenedAt: 1 }],
      repoTabs: () => ['/from-recents'],
    });
    expect(result.kind).toBe('repo');
    if (result.kind === 'repo') expect(result.path).toBe('/from-recents');
  });
});
