import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCommitFilesCache } from '../../apps/desktop/src/core/commitFilesCache';
import { demoLockfileDiff } from '../../apps/desktop/src/core/demo';
import { diffRangeExtractor } from '../../apps/desktop/src/features/diff/layout/diffVirtual';
import { buildFlatDiff } from '../../apps/desktop/src/features/diff/model/flatDiff';
import { createFileViewFollower } from '../../apps/desktop/src/features/ui/fileViewFollow';
import { type PaintClock, scheduleAfterPaint } from '../../apps/desktop/src/shared/afterPaint';

function paintClock() {
  let next = 0;
  const frames = new Map<number, () => void>();
  const tasks = new Map<number, () => void>();
  const flush = (queue: Map<number, () => void>) => {
    const pending = [...queue.values()];
    queue.clear();
    pending.forEach((run) => run());
  };
  const clock: PaintClock = {
    frame: (run) => {
      const id = ++next;
      frames.set(id, run);
      return id;
    },
    cancelFrame: (id) => {
      frames.delete(id);
    },
    task: (run) => {
      const id = ++next;
      tasks.set(id, run);
      return id;
    },
    cancelTask: (id) => {
      tasks.delete(id);
    },
  };
  return { clock, frame: () => flush(frames), task: () => flush(tasks) };
}

describe('commit selection priority', () => {
  it('leaves a paint opportunity between cursor, file list and Diff', () => {
    const time = paintClock();
    const settle = (run: () => void) => scheduleAfterPaint(run, time.clock);
    const files = createFileViewFollower(undefined, undefined, undefined, settle);
    const diff = createFileViewFollower(undefined, undefined, undefined, settle);
    const events = ['cursor'];
    files.follow(() => {
      events.push('files');
      diff.follow(() => events.push('diff'), 'now');
    }, 'now');
    expect(events).toEqual(['cursor']);
    time.frame();
    expect(events).toEqual(['cursor']);
    time.task();
    expect(events).toEqual(['cursor', 'files']);
    time.frame();
    expect(events).toEqual(['cursor', 'files']);
    time.task();
    expect(events).toEqual(['cursor', 'files', 'diff']);
  });

  it('cancels a superseded follow both before and after its frame', () => {
    const time = paintClock();
    const follower = createFileViewFollower(undefined, undefined, undefined, (run) =>
      scheduleAfterPaint(run, time.clock),
    );
    const events: string[] = [];
    follower.follow(() => events.push('a'), 'now');
    follower.follow(() => events.push('b'), 'now');
    time.frame();
    follower.follow(() => events.push('c'), 'now');
    time.task();
    expect(events).toEqual([]);
    time.frame();
    time.task();
    expect(events).toEqual(['c']);
    follower.follow(() => events.push('disposed'), 'now');
    time.frame();
    follower.dispose();
    time.task();
    expect(events).toEqual(['c']);
  });

  it('keeps MultiDiff synchronization behind the immediate Graph selection', () => {
    const source = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/graph/subjectFollow.ts'),
      'utf8',
    );
    const trail = source.slice(
      source.indexOf('export function trailInspector'),
      source.indexOf('export function selectionAfterRefresh'),
    );
    expect(trail).toContain('if (get().selectedOid !== oid) return;');
    expect(trail).toContain('syncMultiDiffForSelection(get, oid)');
    expect(trail.indexOf('prepareCommitReview(')).toBeLessThan(
      trail.indexOf('inspectorFollow.follow('),
    );
    const actions = source.slice(source.indexOf('export function createSubjectFollowActions'));
    expect(actions).not.toContain('syncMultiDiffForSelection(');
  });

  it('windows expansion controls in both inline and split layouts', () => {
    const diff = demoLockfileDiff(true);
    expect(diff.hunks).toHaveLength(130);
    const chrome = { gaps: [], eof: false };
    for (const view of ['inline', 'split'] as const) {
      const rows = buildFlatDiff(diff, view, chrome);
      const offscreen = rows.length - 1;
      rows[offscreen] = { kind: 'expand', hunkIndex: 129, hidden: 10, buttons: ['up'] };
      const visible = diffRangeExtractor(rows, {
        startIndex: 0,
        endIndex: 15,
        overscan: 8,
        count: rows.length,
      });
      expect(visible).toHaveLength(24);
      expect(visible).not.toContain(offscreen);
      const last = diffRangeExtractor(rows, {
        startIndex: offscreen,
        endIndex: offscreen,
        overscan: 8,
        count: rows.length,
      });
      expect(last).toContain(offscreen);
    }
  });
});

it('keeps retained render identity and memoizes heavy commit surfaces', () => {
  const panel = readFileSync(
    join(import.meta.dir, '../../apps/desktop/src/features/diff/DiffPanel.tsx'),
    'utf8',
  );
  expect(panel).toContain('const paintTarget = doc.paintTarget ?? target;');
  expect(panel).toContain('context={paintContext}');
  expect(panel).toContain('memo(DiffViewer)');
  expect(panel).toContain('memo(DiffMinimap)');
  expect(panel).toContain('if (!paint || !actionsReady) return;');
});

describe('commit file list reads', () => {
  it('shares pending and completed requests without mixing repositories or commits', async () => {
    const cache = createCommitFilesCache<string[]>();
    let reads = 0;
    const load = async () => {
      reads++;
      return ['bun.lock'];
    };
    const first = cache.read('/repo-a', 'a', load);
    expect(cache.peek('/repo-a', 'a')).toBeUndefined();
    expect(cache.read('/repo-a', 'a', load)).toBe(first);
    await first;
    expect(cache.peek('/repo-a', 'a')).toEqual(['bun.lock']);
    expect(cache.peek('/repo-b', 'a')).toBeUndefined();
    expect(cache.read('/repo-a', 'a', load)).toBe(first);
    await cache.read('/repo-a', 'b', load);
    await cache.read('/repo-b', 'a', load);
    expect(reads).toBe(3);
  });

  it('retries failures and bounds completed entries', async () => {
    const cache = createCommitFilesCache<string[]>(2);
    await expect(
      cache.read('/repo', 'a', async () => {
        throw new Error('missing');
      }),
    ).rejects.toThrow('missing');
    const a = cache.read('/repo', 'a', async () => ['a']);
    await a;
    await cache.read('/repo', 'b', async () => ['b']);
    await cache.read('/repo', 'c', async () => ['c']);
    expect(cache.peek('/repo', 'a')).toBeUndefined();
    const refreshed = cache.read('/repo', 'a', async () => ['a']);
    expect(refreshed).not.toBe(a);
    expect(await refreshed).toEqual(['a']);
  });
});
