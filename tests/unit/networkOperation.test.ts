import { describe, expect, it } from 'bun:test';
import { serializeNetworkOperation } from '../../apps/desktop/src/features/repository/networkOperation';

describe('repository network operation serialization', () => {
  it('blocks the same repository while allowing another repository', async () => {
    let release!: () => void;
    const first = serializeNetworkOperation(
      '/repos/a',
      'Fetch',
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    let blockedBy = '';
    let duplicateRan = false;
    const duplicate = await serializeNetworkOperation(
      '/repos/a',
      'Push',
      async () => {
        duplicateRan = true;
      },
      (label) => (blockedBy = label),
    );
    const other = await serializeNetworkOperation('/repos/b', 'Pull', async () => 'done');

    expect(duplicate).toBeUndefined();
    expect(duplicateRan).toBe(false);
    expect(blockedBy).toBe('Fetch');
    expect(other).toBe('done');

    release();
    await first;
    expect(await serializeNetworkOperation('/repos/a', 'Push', async () => 'released')).toBe(
      'released',
    );
  });

  it('releases the repository after failure', async () => {
    await expect(
      serializeNetworkOperation('/repos/failure', 'Fetch', async () => {
        throw new Error('offline');
      }),
    ).rejects.toThrow('offline');
    expect(await serializeNetworkOperation('/repos/failure', 'Pull', async () => 'retry')).toBe(
      'retry',
    );
  });
});
