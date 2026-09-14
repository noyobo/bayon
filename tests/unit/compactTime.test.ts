import { describe, expect, it } from 'bun:test';
import { COMPACT_TIME_WIDTH_SAMPLES, compactTime, timeAgo } from '@/shared/utils';

const now = 1_800_000_000;
const DAY = 86400;

describe('compactTime', () => {
  it('is number, space, then a pluralized unit', () => {
    expect(compactTime(now - 20, now)).toBe('just now');
    expect(compactTime(now - 60, now)).toBe('1 min');
    expect(compactTime(now - 5 * 60, now)).toBe('5 mins');
    expect(compactTime(now - 3600, now)).toBe('1 hour');
    expect(compactTime(now - 3 * 3600, now)).toBe('3 hours');
    expect(compactTime(now - 86400, now)).toBe('1 day');
    expect(compactTime(now - 2 * 86400, now)).toBe('2 days');
    expect(compactTime(now - 40 * 86400, now)).toBe('1 month');
    expect(compactTime(now - 80 * 86400, now)).toBe('2 months');
    expect(compactTime(now - 400 * 86400, now)).toBe('1 year');
    expect(compactTime(now - 800 * 86400, now)).toBe('2 years');
  });

  it('bucket caps stay within COMPACT_TIME_WIDTH_SAMPLES', () => {
    const caps = [
      compactTime(now - 20, now),
      compactTime(now - 59 * 60, now),
      compactTime(now - 23 * 3600, now),
      compactTime(now - 29 * DAY, now),
      compactTime(now - 364 * DAY, now),
      compactTime(now - 10 * 365 * DAY, now),
    ];
    expect(caps).toEqual(['just now', '59 mins', '23 hours', '29 days', '12 months', '10 years']);
    for (const label of caps) {
      expect(COMPACT_TIME_WIDTH_SAMPLES as readonly string[]).toContain(label);
    }
  });
});

describe('timeAgo', () => {
  it('reuses compactTime buckets and adds ago', () => {
    expect(timeAgo(now - 20, now)).toBe('just now');
    expect(timeAgo(now - 5 * 60, now)).toBe('5 mins ago');
    expect(timeAgo(now - 2 * 86400, now)).toBe('2 days ago');
  });
});
