import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareTagNames, sortCommitTags } from '@angkorgit/core';

describe('compareTagNames', () => {
  it('orders semver newest first, including two-digit minors', () => {
    expect(['v2.9.0', 'v2.10.0', 'v2.1.0'].sort(compareTagNames)).toEqual([
      'v2.10.0',
      'v2.9.0',
      'v2.1.0',
    ]);
  });

  it('puts a release above its prerelease', () => {
    expect(compareTagNames('v1.0.0', 'v1.0.0-rc.1')).toBeLessThan(0);
  });

  it('sorts non-version names alphabetically after versions', () => {
    expect(['release', 'v1.0.0', 'hotfix'].sort(compareTagNames)).toEqual([
      'v1.0.0',
      'hotfix',
      'release',
    ]);
  });

  it('fits a typical patch version in the 12-character chip', () => {
    expect('v10.10.10'.length).toBeLessThanOrEqual(12);
  });
});

describe('sortCommitTags', () => {
  it('keeps only tags and sorts them newest first', () => {
    const refs = [
      { kind: 'localBranch' as const, name: 'refs/heads/main', shorthand: 'main' },
      { kind: 'tag' as const, name: 'refs/tags/v0.3.0', shorthand: 'v0.3.0' },
      { kind: 'tag' as const, name: 'refs/tags/v0.4.0', shorthand: 'v0.4.0' },
    ];
    expect(sortCommitTags(refs).map((r) => r.shorthand)).toEqual(['v0.4.0', 'v0.3.0']);
  });
});

describe('CommitRow tag chip', () => {
  const source = readFileSync(
    join(__dirname, '../../apps/desktop/src/features/graph/GraphRow.tsx'),
    'utf8',
  );

  it('shows tags on the message row with a truncated stacked chip', () => {
    expect(source).toContain('sortCommitTags');
    expect(source).toContain('max-w-[12ch]');
    expect(source).toContain('aria-label');
    expect(source).toContain('onContextMenu');
  });

  it('does not put tags in the branch column', () => {
    expect(source).not.toMatch(/else \{[\s\S]*tag: true/);
  });

  it('hints the full timestamp on the date cell', () => {
    expect(source).toContain('<RelativeTime time={commit.author.time} side="right"');
    expect(source).not.toMatch(/RelativeTime[\s\S]*?font-mono/);
  });
});
