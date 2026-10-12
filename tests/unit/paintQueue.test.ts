import { describe, expect, it } from 'bun:test';
import { createPaintQueue } from '../../apps/desktop/src/shared/afterPaint';

function harness() {
  const scheduled = new Set<() => void>();
  const queue = createPaintQueue((run) => {
    scheduled.add(run);
    return () => scheduled.delete(run);
  });
  const paint = () => {
    const batch = [...scheduled];
    scheduled.clear();
    for (const run of batch) run();
  };
  return { queue, paint, scheduled };
}

describe('review document paint queue', () => {
  it('publishes warm documents one at a time across paint opportunities', () => {
    const { queue, paint, scheduled } = harness();
    const mounted: number[] = [];
    for (let index = 0; index < 5; index++) queue.push(() => mounted.push(index));
    expect(mounted).toEqual([]);
    expect(scheduled.size).toBe(1);
    for (let index = 0; index < 5; index++) {
      paint();
      expect(mounted).toEqual(Array.from({ length: index + 1 }, (_, value) => value));
    }
    expect(scheduled.size).toBe(0);
  });

  it('cancels superseded bodies and accepts the next review', () => {
    const { queue, paint } = harness();
    const mounted: string[] = [];
    queue.push(() => mounted.push('old first'));
    queue.push(() => mounted.push('old second'));
    queue.clear();
    queue.push(() => mounted.push('new'));
    paint();
    paint();
    expect(mounted).toEqual(['new']);
  });
});
