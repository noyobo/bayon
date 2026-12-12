import { afterEach, expect, it, spyOn } from 'bun:test';
import { act, cleanup, render } from '@testing-library/react';
import { RelativeTime } from '../../apps/desktop/src/components/RelativeTime';
import {
  createRelativeClock,
  relativeClock,
} from '../../apps/desktop/src/components/relativeClock';

afterEach(cleanup);

/** Frozen wall clock: a January 2027 instant, past anything a real run reads. */
const T0 = 1_800_000_000_000;
const MINUTE = 60_000;

it('drives every subscriber from one timer that stops with the last one', async () => {
  let now = T0;
  const clock = createRelativeClock({ tickMs: 20, read: () => now });
  const seen: number[] = [];
  const stopFirst = clock.subscribe(() => seen.push(clock.getSnapshot()));
  const stopSecond = clock.subscribe(() => seen.push(clock.getSnapshot()));

  expect(clock.getSnapshot()).toBe(T0);

  now = T0 + MINUTE;
  clock.publish();
  expect(seen).toEqual([T0 + MINUTE, T0 + MINUTE]);

  // The store owns the interval; no subscriber schedules its own.
  const beforeTicks = seen.length;
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(seen.length).toBeGreaterThan(beforeTicks);

  // Last unsubscribe releases the timer, so an idle app wakes for nothing.
  stopFirst();
  stopSecond();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const afterStop = seen.length;
  await new Promise((resolve) => setTimeout(resolve, 80));
  expect(seen.length).toBe(afterStop);
});

it('re-labels an open row when the shared clock moves on', () => {
  const now = spyOn(Date, 'now').mockReturnValue(T0);
  try {
    const view = render(<RelativeTime time={T0 / 1000 - 20} />);
    expect(view.container.textContent).toBe('just now');

    // Five minutes after the commit, with no store write and no new props.
    now.mockReturnValue(T0 + 5 * MINUTE);
    act(() => relativeClock.publish());
    expect(view.container.textContent).toBe('5 mins');

    now.mockReturnValue(T0 + 3 * 3_600_000);
    act(() => relativeClock.publish());
    expect(view.container.textContent).toBe('3 hours');
  } finally {
    now.mockRestore();
    // Leave the shared clock on the real wall clock for the rest of the run.
    act(() => relativeClock.publish());
  }
});
