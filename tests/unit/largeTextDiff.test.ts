import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FileDiff } from '@bayon/core';
import {
  isLargeTextDiff,
  isLargeTextLines,
  MAX_CHARACTERS_PER_LINE,
  MAX_REASONABLE_DIFF_CHARS,
} from '../../apps/desktop/src/features/diff/model/largeTextDiff';
import { moreCharactersHtml } from '../../apps/desktop/src/features/diff/render/diffShared';
import { windowedLineContent } from '../../apps/desktop/src/shared/highlight';

function file(lines: string[], extra: Partial<FileDiff> = {}): FileDiff {
  return {
    path: 'a.js',
    oldPath: null,
    status: 'modified',
    hunks: [
      {
        header: '@@ -1,1 +1,1 @@',
        oldStart: 1,
        oldLines: lines.length,
        newStart: 1,
        newLines: lines.length,
        lines: lines.map((content, i) => ({
          kind: 'addition',
          oldLineNo: null,
          newLineNo: i + 1,
          content,
        })),
      },
    ],
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: lines.length,
    deletions: 0,
    oldBytes: null,
    newBytes: null,
    ...extra,
  };
}

function read(rel: string): string {
  return readFileSync(join(import.meta.dir, rel), 'utf8');
}

describe('isLargeTextLines', () => {
  it('still classifies a line past 5000 characters', () => {
    expect(isLargeTextLines(['const x = 1;'])).toBe(false);
    expect(isLargeTextLines(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)])).toBe(true);
  });
});

describe('isLargeTextDiff', () => {
  it('lets a short text diff through', () => {
    expect(isLargeTextDiff(file(['const x = 1;']))).toBe(false);
    expect(isLargeTextDiff(file(['x'.repeat(MAX_CHARACTERS_PER_LINE)]))).toBe(false);
  });

  it('classifies a line longer than 5000 characters', () => {
    expect(isLargeTextDiff(file(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)]))).toBe(true);
  });

  it('classifies hunk contents at the ~4.4MB cap', () => {
    const chunk = 'x'.repeat(4000);
    const n = Math.ceil(MAX_REASONABLE_DIFF_CHARS / chunk.length);
    expect(isLargeTextDiff(file(Array.from({ length: n }, () => chunk)))).toBe(true);
  });

  it('skips binary and image diffs', () => {
    const huge = file(['x'.repeat(MAX_CHARACTERS_PER_LINE + 1)]);
    expect(isLargeTextDiff({ ...huge, isBinary: true })).toBe(false);
    expect(isLargeTextDiff({ ...huge, isImage: true })).toBe(false);
  });
});

describe('large diff paint', () => {
  it('does not ask before painting a large diff or blame', () => {
    const viewer = read('../../apps/desktop/src/features/diff/DiffViewer.tsx');
    const blame = read('../../apps/desktop/src/features/blame/BlamePanel.tsx');
    const gate = read('../../apps/desktop/src/features/diff/model/largeTextDiff.ts');
    expect(viewer).not.toContain('Show Diff');
    expect(viewer).not.toContain('LargeTextBlankslate');
    expect(viewer).not.toContain('isGatedLargeText');
    expect(viewer).toContain('VirtualInlineDiff');
    expect(viewer).toContain('VirtualSplitDiff');
    expect(blame).not.toContain('Show Blame');
    expect(blame).not.toContain('isGatedLargeText');
    expect(blame).toContain('lineWindow');
    expect(gate).not.toContain('revealLargeDiff');
    expect(gate).not.toContain('isGatedLargeTextDiff');
  });

  it('windows a minified line to the viewport instead of mounting it', () => {
    const virtual = read('../../apps/desktop/src/features/diff/render/VirtualDiff.tsx');
    expect(virtual).toContain('lineWindow');
    expect(read('../../apps/desktop/src/features/diff/layout/diffVirtual.ts')).toContain(
      'useVirtualizer',
    );
    const shown = windowedLineContent('a'.repeat(300_000), 0, 960);
    expect(shown.length).toBeGreaterThan(100);
    expect(shown.length).toBeLessThan(200);
  });

  it('names how many characters a clipped line left out', () => {
    const html = moreCharactersHtml(1234);
    expect(html).toContain('1,234 more characters');
    expect(html).toContain('5,000');
  });
});
