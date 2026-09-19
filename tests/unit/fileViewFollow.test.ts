import { describe, expect, it } from 'bun:test';
import {
  createFileViewFollower,
  fileViewFollowMode,
} from '../../apps/desktop/src/features/ui/fileViewFollow';

function fakeTimers() {
  const timers: Array<{ id: number; fn: () => void }> = [];
  let nextId = 1;
  return {
    timers,
    schedule: (fn: () => void) => {
      const id = nextId++;
      timers.push({ id, fn });
      return id;
    },
    cancel: (id: number) => {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    flush() {
      const pending = timers.splice(0);
      for (const t of pending) t.fn();
    },
  };
}

describe('fileViewFollowMode', () => {
  it('stays idle while another row is in that direction', () => {
    expect(fileViewFollowMode(true)).toBe('idle');
  });

  it('opens now on the first or last row', () => {
    expect(fileViewFollowMode(false)).toBe('now');
  });
});

describe('createFileViewFollower', () => {
  it('coalesces idle follows to the last run', () => {
    const calls: string[] = [];
    const time = fakeTimers();
    const follower = createFileViewFollower(time.schedule, time.cancel);
    follower.follow(() => calls.push('a'), 'idle');
    follower.follow(() => calls.push('b'), 'idle');
    expect(calls).toEqual([]);
    expect(time.timers).toHaveLength(1);
    time.flush();
    expect(calls).toEqual(['b']);
  });

  it('runs now immediately and cancels a pending idle', () => {
    const calls: string[] = [];
    const time = fakeTimers();
    const follower = createFileViewFollower(time.schedule, time.cancel);
    follower.follow(() => calls.push('idle'), 'idle');
    follower.follow(() => calls.push('now'), 'now');
    expect(calls).toEqual(['now']);
    expect(time.timers).toHaveLength(0);
    time.flush();
    expect(calls).toEqual(['now']);
  });
});
