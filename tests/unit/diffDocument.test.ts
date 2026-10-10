import { describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import { readFileSync } from 'fs';
import { join } from 'path';
import { combineWorkingCopyDiffs } from '../../apps/desktop/src/features/diff/document/diffDocument';
import { virtualDiffKey } from '../../apps/desktop/src/features/diff/render/VirtualDiff';

function context(n: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo: n, newLineNo: n, content };
}

function file(lines: DiffLine[]): FileDiff {
  const hunk: DiffHunk = {
    header: `@@ -1,${lines.length} +1,${lines.length} @@`,
    oldStart: 1,
    oldLines: lines.length,
    newStart: 1,
    newLines: lines.length,
    lines,
  };
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    additions: 0,
    deletions: 0,
    isBinary: false,
    isImage: false,
    oldBytes: null,
    newBytes: null,
    hunks: [hunk],
  };
}

describe('Diff document (#122)', () => {
  it('DiffPanel and File history load through useDiffDocument', () => {
    const root = join(__dirname, '../..');
    const panel = readFileSync(join(root, 'apps/desktop/src/features/diff/DiffPanel.tsx'), 'utf8');
    const history = readFileSync(
      join(root, 'apps/desktop/src/features/history/FileHistoryPanel.tsx'),
      'utf8',
    );
    const doc = readFileSync(
      join(root, 'apps/desktop/src/features/diff/document/diffDocument.ts'),
      'utf8',
    );
    expect(panel).toContain('useDiffDocument');
    expect(panel).not.toContain('setFileText(null)');
    expect(panel).not.toContain('useExpandedDiff');
    expect(history).toContain('useDiffDocument');
    expect(history).not.toContain('setFileText(null)');
    expect(doc).toContain('texts.key === resolved.key');
    expect(doc).toContain('sides:');
  });

  it('combines working-copy sides in file order and remembers which hunk is staged', () => {
    const unstaged = file([context(1, 'keep')]);
    unstaged.hunks[0]!.oldStart = 40;
    const staged = file([context(2, 'index')]);
    staged.hunks[0]!.oldStart = 10;
    staged.additions = 2;
    unstaged.additions = 3;
    const combined = combineWorkingCopyDiffs(unstaged, staged);
    expect(combined?.diff.hunks).toHaveLength(2);
    expect(combined?.diff.hunks[0]?.lines[0]?.content).toBe('index');
    expect(combined?.origin).toEqual([
      { staged: true, index: 0 },
      { staged: false, index: 0 },
    ]);
    expect(combined?.diff.additions).toBe(5);
  });

  it('virtualDiffKey ignores late Expand text', () => {
    const diff = file([context(1, 'a'), context(2, 'b')]);
    const key = virtualDiffKey('inline', diff);
    expect(key).toBe(virtualDiffKey('inline', diff));
    expect(key.includes('collapsed')).toBe(false);
    expect(key.startsWith('inline:')).toBe(true);
    expect(virtualDiffKey('split', diff)).not.toBe(key);
  });

  it('Virtual paint owns remount key; DiffViewer only passes diff', () => {
    const root = join(__dirname, '../..');
    const viewer = readFileSync(
      join(root, 'apps/desktop/src/features/diff/DiffViewer.tsx'),
      'utf8',
    );
    const virtual = readFileSync(
      join(root, 'apps/desktop/src/features/diff/render/VirtualDiff.tsx'),
      'utf8',
    );
    expect(viewer).not.toContain('virtualDiffKey');
    expect(viewer).not.toContain('flattenInlineDiff');
    expect(viewer).toContain('<VirtualInlineDiff {...props} />');
    expect(viewer).not.toContain('isChromeFlushTop');
    expect(virtual).toContain("key={virtualDiffKey('inline', diff)}");
    expect(virtual).toContain("key={virtualDiffKey('split', diff)}");
    expect(virtual).toContain('isChromeFlushTop');
  });
});
