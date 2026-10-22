import { describe, expect, it } from 'bun:test';
import {
  DEMO_CLEAN_REPO_PATH,
  DEMO_TAB_CHANGE_FILE,
  demoStatusAt,
  demoToggleRepoTabChange,
  demoWorld,
} from '../../apps/desktop/src/core/demo';
import {
  countChangedFiles,
  repoTabChangeDescription,
} from '../../apps/desktop/src/features/repository/repoTabStatus';
import { createRepoTabStatusMonitor } from '../../apps/desktop/src/features/repository/repoTabStatusMonitor';

const changed = { files: [{ path: 'new.ts' }, { path: 'new.ts' }, { path: 'deleted.ts' }] };

describe('repository tab changes', () => {
  it('counts files once and distinguishes unknown, failed and clean reads', () => {
    expect(countChangedFiles(changed.files)).toBe(2);
    expect(repoTabChangeDescription(undefined)).toBe('Checking changes');
    expect(repoTabChangeDescription(null)).toBe('Change status unavailable');
    expect(repoTabChangeDescription(0)).toBe('No uncommitted changes');
    expect(repoTabChangeDescription(1)).toBe('1 changed file');
    expect(repoTabChangeDescription(2)).toBe('2 changed files');
  });

  it('refreshes background repositories without switching the active repository', async () => {
    let files = changed.files;
    const updates: Array<[string, number | null]> = [];
    const read: string[] = [];
    const monitor = createRepoTabStatusMonitor({
      activePath: () => '/active',
      readStatus: async (path) => {
        read.push(path);
        return { files };
      },
      publish: (path, count) => updates.push([path, count]),
    });
    monitor.setPaths(['/active', '/background']);
    await monitor.refresh();
    files = [];
    await monitor.refresh();
    expect(read).toEqual(['/background', '/background']);
    expect(updates).toEqual([
      ['/background', 2],
      ['/background', 0],
    ]);
    monitor.dispose();
  });

  it('ignores late responses for closed/reopened tabs and newly active repositories', async () => {
    let resolve!: (status: typeof changed) => void;
    let active: string | null = null;
    const updates: number[] = [];
    const monitor = createRepoTabStatusMonitor({
      activePath: () => active,
      readStatus: () =>
        new Promise<typeof changed>((done) => {
          resolve = done;
        }),
      publish: (_path, count) => {
        if (count !== null) updates.push(count);
      },
    });
    monitor.setPaths(['/background']);
    const first = monitor.refresh();
    monitor.setPaths([]);
    monitor.setPaths(['/background']);
    resolve(changed);
    await first;
    expect(updates).toEqual([]);
    const second = monitor.refresh();
    active = '/background';
    monitor.invalidate('/background');
    active = '/other';
    resolve(changed);
    await second;
    expect(updates).toEqual([]);
    monitor.dispose();
  });

  it('coalesces overlapping refreshes and never publishes after disposal', async () => {
    let resolve!: (status: typeof changed) => void;
    let reads = 0;
    const updates: number[] = [];
    const monitor = createRepoTabStatusMonitor({
      activePath: () => null,
      readStatus: () => {
        reads += 1;
        return reads === 1
          ? new Promise<typeof changed>((done) => {
              resolve = done;
            })
          : Promise.resolve(changed);
      },
      publish: (_path, count) => {
        if (count !== null) updates.push(count);
      },
    });
    monitor.setPaths(['/background']);
    const first = monitor.refresh();
    expect(monitor.refresh()).toBe(first);
    expect(reads).toBe(1);
    monitor.dispose();
    resolve(changed);
    await first;
    expect(updates).toEqual([]);
    expect(reads).toBe(1);
  });

  it('keeps failures unknown and ignores requests completing after disposal', async () => {
    const updates: Array<number | null> = [];
    const monitor = createRepoTabStatusMonitor({
      activePath: () => null,
      readStatus: async () => {
        throw new Error('unavailable');
      },
      publish: (_path, count) => updates.push(count),
    });
    monitor.setPaths(['/background']);
    await monitor.refresh();
    expect(updates).toEqual([null]);
    monitor.dispose();
    await monitor.refresh();
    expect(updates).toEqual([null]);
  });
});

describe('repository tab demo', () => {
  it('can change a clean background repository and return it to clean without activating it', () => {
    const world = demoWorld(DEMO_CLEAN_REPO_PATH);
    const before = world.files;
    try {
      expect(demoStatusAt(DEMO_CLEAN_REPO_PATH).files).toHaveLength(0);
      demoToggleRepoTabChange(DEMO_CLEAN_REPO_PATH);
      const dirty = demoStatusAt(DEMO_CLEAN_REPO_PATH);
      expect(dirty.files).toHaveLength(1);
      expect(dirty.files[0]).toMatchObject({ path: DEMO_TAB_CHANGE_FILE, unstaged: 'untracked' });
      demoToggleRepoTabChange(DEMO_CLEAN_REPO_PATH);
      expect(demoStatusAt(DEMO_CLEAN_REPO_PATH).files).toHaveLength(0);
    } finally {
      world.files = before;
    }
  });
});
