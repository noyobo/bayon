import { describe, expect, it } from 'bun:test';
import {
  commitDiffResourceKey,
  createReviewCache,
} from '../../apps/desktop/src/core/commitReviewResources';
import { demoManyFileReviewDiff } from '../../apps/desktop/src/core/demo';
import { reviewChangeOffsets } from '../../apps/desktop/src/features/diff/model/reviewGeometry';

describe('shared commit review documents', () => {
  it('shares pending and resolved reads, and retries failures', async () => {
    const cache = createReviewCache<string>(16, (value) => value.length);
    let calls = 0;
    const load = async () => {
      calls++;
      return 'document';
    };
    const first = cache.read('a', load);
    expect(cache.read('a', load)).toBe(first);
    await first;
    expect(cache.read('a', load)).toBe(first);
    expect(calls).toBe(1);
    await expect(
      cache.read('bad', async () => {
        throw new Error('failed');
      }),
    ).rejects.toThrow('failed');
    expect(await cache.read('bad', async () => 'retry')).toBe('retry');
  });

  it('evicts by byte budget and does not retain one oversized file', async () => {
    const cache = createReviewCache<string>(10, (value) => value.length);
    const a = cache.read('a', async () => '123456');
    await a;
    await cache.read('b', async () => 'abcdef');
    expect(cache.read('a', async () => 'a')).not.toBe(a);
    const large = cache.read('large', async () => 'x'.repeat(20));
    await large;
    expect(cache.read('large', async () => 'large')).not.toBe(large);
  });

  it('separates comparison options and shares equivalent default context', () => {
    const key = commitDiffResourceKey('/repo', 'oid', 'a.ts', null, undefined, false);
    expect(commitDiffResourceKey('/repo', 'oid', 'a.ts', undefined, 3, false)).toBe(key);
    expect(commitDiffResourceKey('/repo', 'oid', 'a.ts', null, 3, true)).not.toBe(key);
    expect(commitDiffResourceKey('/repo', 'other', 'a.ts', null, 3, false)).not.toBe(key);
  });

  it('exercises many independently mounted files and reuses navigation geometry', () => {
    const files = demoManyFileReviewDiff();
    expect(files).toHaveLength(34);
    expect(new Set(files.map((file) => file.path)).size).toBe(34);
    expect(files[0].hunks).toHaveLength(130);
    expect(files.some((file) => file.isImage)).toBe(true);
    expect(files.some((file) => file.isBinary)).toBe(true);
    expect(reviewChangeOffsets(files[0], 'inline')).toBe(reviewChangeOffsets(files[0], 'inline'));
    expect(reviewChangeOffsets(files[0], 'inline').length).toBeGreaterThan(100);
  });
});
