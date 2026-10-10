import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { commitInclusionState } from '@bayon/core';
import {
  demoFileDiff,
  demoFileDiffFor,
  demoStageHunk,
  demoUnstageHunk,
  demoWorld,
} from '@/core/demo';
import { combineWorkingCopyDiffs } from '@/features/diff/document/diffDocument';

describe('CommitGraph demo hunk operations', () => {
  it('round-trips every hunk through partial, fully staged and fully unstaged states', () => {
    const repo = '/Users/demo/projects/graph-hunk-round-trip';
    const world = demoWorld(repo);
    const path = demoFileDiff.path;
    const row = world.files.find((file) => file.path === path)!;
    const read = (staged: boolean) => demoFileDiffFor(path, staged, undefined, world);
    const original = demoFileDiff.hunks.map((hunk) => hunk.header);
    expect(read(true).hunks.map((hunk) => hunk.header)).toEqual([original[0]!]);
    expect(commitInclusionState([row])).toBe('indeterminate');
    for (let remaining = original.length - 1; remaining > 0; remaining--) {
      const picked = read(false).hunks[0]!.header;
      demoStageHunk(repo, path, 0);
      expect(read(true).hunks.some((hunk) => hunk.header === picked)).toBe(true);
      expect(read(false).hunks).toHaveLength(remaining - 1);
      expect(read(true).hunks).toHaveLength(original.length - remaining + 1);
      const combined = combineWorkingCopyDiffs(read(false), read(true))!;
      expect(combined.diff.hunks.map((hunk) => hunk.header)).toEqual(original);
    }
    expect(commitInclusionState([row])).toBe(true);
    for (let remaining = original.length; remaining > 0; remaining--) {
      const picked = read(true).hunks[remaining - 1]!.header;
      demoUnstageHunk(repo, path, remaining - 1);
      expect(read(false).hunks.some((hunk) => hunk.header === picked)).toBe(true);
      expect(read(true).hunks).toHaveLength(remaining - 1);
      expect(read(false).hunks).toHaveLength(original.length - remaining + 1);
    }
    expect(commitInclusionState([row])).toBe(false);
    expect(read(false).hunks.map((hunk) => hunk.header)).toEqual(original);
    expect(demoFileDiffFor(path, true).hunks).toHaveLength(1);
  });

  it('keeps the whitespace selection explanation in View options', () => {
    const source = readFileSync(
      new URL('../../apps/desktop/src/features/diff/render/diffChrome.tsx', import.meta.url),
      'utf8',
    );
    expect(source).not.toContain('if (ignoreWhitespace) return null');
    const options = readFileSync(
      new URL('../../apps/desktop/src/features/diff/DiffOptionsToolbar.tsx', import.meta.url),
      'utf8',
    );
    expect(options).toContain('ignoreWhitespace && staging ? optionNote(STAGE_OFF) : null');
  });
});
