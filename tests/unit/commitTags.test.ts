import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compareTagNames, sortCommitTags, splitNpmPackageTag } from '@bayon/core';
import { expectOrder, sliceBetween } from '../sourceOrder';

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

describe('splitNpmPackageTag', () => {
  it('separates scoped and unscoped package versions', () => {
    expect(splitNpmPackageTag('@tuya-miniapp/overlay@5.0.0-alpha.19')).toEqual({
      packageName: '@tuya-miniapp/overlay',
      version: '5.0.0-alpha.19',
    });
    expect(splitNpmPackageTag('react@19.3.0')).toEqual({
      packageName: 'react',
      version: '19.3.0',
    });
  });

  it('leaves ordinary Git tags intact', () => {
    expect(splitNpmPackageTag('v1.0.0')).toBeNull();
    expect(splitNpmPackageTag('release@latest')).toBeNull();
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
    // No native title — it stacks under CommitHoverTip and sticks after keyboard focus moves.
    expect(source).not.toMatch(/function CommitTags[\s\S]*?title=\{names\.join/);
  });

  it('does not put tags in the branch column', () => {
    expect(source).not.toMatch(/else \{[\s\S]*tag: true/);
  });

  it('hints the full timestamp on the date cell', () => {
    // Scoped to the element: the loose form matched the import line plus any
    // font-mono hundreds of lines below it.
    const dateCell = sliceBetween(source, '<RelativeTime', '/>');
    expectOrder(dateCell, 'time={commit.author.time}', 'side="left"');
    expect(dateCell).not.toContain('font-mono');
  });
});

describe('Commit Details tags', () => {
  const source = readFileSync(
    join(__dirname, '../../apps/desktop/src/features/inspector/CommitDetails.tsx'),
    'utf8',
  );

  it('places an expandable wrapping tag list below the commit message', () => {
    expect(source).toContain('sortCommitTags(commit.refs)');
    expect(source).toContain("commit.refs.filter((ref) => ref.kind !== 'tag')");
    expect(source).toContain('splitNpmPackageTag(tag.shorthand)');
    expectOrder(source, 'key={tag.name}', 'tone="primary"');
    expect(source).toContain("'flex flex-wrap gap-1.5'");
    expect(source).toContain(
      'flex shrink-0 items-start gap-1.5 border-t border-border-subtle px-2.5 pb-1.5 pt-1.5 text-muted',
    );
    expect(source).toContain(
      'max-w-full rounded-shape-sm px-1.5 py-0 text-[10px] font-normal leading-4',
    );
    expect(source).toContain('text-primary');
    expect(source).toContain('text-muted');
    expect(source).toContain('aria-label="Commit tags"');
    expect(source).toContain('aria-expanded={tagsExpanded}');
    expect(source).toContain("'max-h-10 overflow-hidden'");
    expectOrder(source, 'aria-label="Commit message"', 'aria-label="Commit tags"');
    // The plate moved to the enclosing Panel; the body keeps its own radius and inset.
    expect(source).toContain('rounded-shape px-2.5 py-2');
  });

  it('uses commit metadata as the internal section header, not another island', () => {
    expect(source).toContain('className="h-px !bg-border-subtle"');
    expect(source).toContain('aria-label="Resize commit message"');
    // A cap, not a class override: the saved split is shared by every commit (#135).
    expect(source).toContain("maxSize={messageCollapsed ? '32px' : undefined}");
    expect(source.indexOf('<Avatar name={commit.author.name}')).toBeLessThan(
      source.indexOf('aria-label="Commit message"'),
    );
    expect(source).toContain('triggerClassName="min-w-0 max-w-64 flex-1"');
    expect(source).toContain('triggerClassName="shrink-0"');
    expect(source).toContain('triggerClassName="ml-auto shrink-0"');
    expect(source).toContain(
      'max-w-[7rem] shrink-0 select-text truncate text-[11px] font-medium text-foreground',
    );
    expect(source.indexOf('<IssueText text={commit.summary} />')).toBeLessThan(
      source.indexOf('title={committerNote}'),
    );
    expect(source).toContain('{commit.body?.trim() ? (');
    expect(source).not.toContain('islandPanelClass');
  });
});
