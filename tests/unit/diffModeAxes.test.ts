import { afterEach, describe, expect, it } from 'bun:test';
import type { DiffHunk, DiffLine, FileDiff } from '@bayon/core';
import {
  DEMO_PARTIAL_HUNK_PATH,
  demoFileDiffFor,
  demoFileText,
  demoStageHunk,
  resetDemoPartialHunks,
} from '../../apps/desktop/src/core/demo';
import {
  assembleCommitPaint,
  assembleWorkingCopyPaint,
  expandFromSide,
} from '../../apps/desktop/src/features/diff/document/diffPaint';
import {
  applyOriginalHunkIndex,
  isDiffFullyExpanded,
  originalHunkIndexes,
} from '../../apps/desktop/src/features/diff/model/flatDiff';
import {
  expandWholeTextDiff,
  splitFileLines,
} from '../../apps/desktop/src/features/diff/model/textDiffExpansion';
import { flattenInlineDiff } from '../../apps/desktop/src/features/diff/render/VirtualDiff';

/**
 * Mode-axes seam locks for Diff paint crosses — not an N×M matrix.
 * Crosses: whole × EOF(lineCount); demo mixed × whole × stage.
 */

function line(newLineNo: number, oldLineNo: number, content: string): DiffLine {
  return { kind: 'context', oldLineNo, newLineNo, content };
}

function hunk(
  oldStart: number,
  oldLines: number,
  newStart: number,
  newLines: number,
  lines: DiffLine[] = [],
): DiffHunk {
  return {
    header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`,
    oldStart,
    oldLines,
    newStart,
    newLines,
    lines,
  };
}

function file(hunks: DiffHunk[]): FileDiff {
  return {
    path: 'a.ts',
    oldPath: null,
    status: 'modified',
    hunks,
    isBinary: false,
    isImage: false,
    oldImage: null,
    newImage: null,
    additions: 0,
    deletions: 0,
    oldBytes: null,
    newBytes: null,
  };
}

const numbered = Array.from({ length: 80 }, (_, i) => `L${i + 1}`);
const BAYON = '/Users/demo/projects/bayon';

describe('mode axes — whole × EOF', () => {
  it('under whole-file, EOF uses lineCount (old bug passed null)', () => {
    const addition = line(21, 21, 'L21');
    addition.kind = 'addition';
    const original = file([hunk(21, 1, 21, 1, [addition])]);
    const whole = expandWholeTextDiff(original, numbered);
    // Without a count, fully-expanded still cannot claim EOF for modified files.
    expect(isDiffFullyExpanded(whole, null)).toBe(false);
    expect(expandFromSide(whole, null, true, true, () => {}).eof).toBe(false);
    expect(expandFromSide(whole, numbered.length, true, true, () => {}).eof).toBe(true);
    // Commit / History paint shares this seam.
    expect(assembleCommitPaint(whole, numbered.length, true, true, () => {})?.expand?.eof).toBe(
      true,
    );
  });
});

describe('mode axes — demo mixed × whole', () => {
  afterEach(() => {
    resetDemoPartialHunks();
  });

  function paintWhole() {
    const unstaged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false);
    const staged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true);
    const text = demoFileText(DEMO_PARTIAL_HUNK_PATH, false)!;
    const lines = splitFileLines(text);
    const side = (original: FileDiff) => ({
      original,
      shown: original,
      expand: () => {},
      expandable: true,
      lineCount: lines.length,
      lines,
    });
    return assembleWorkingCopyPaint({
      shown: unstaged,
      sides: { unstaged: side(unstaged), staged: side(staged) },
      expand: () => {},
      expandable: true,
      lineCount: lines.length,
      wholeFile: true,
    });
  }

  it('keeps the demo three-hunk mixed fixture filled under whole, with stage remap', () => {
    const paint = paintWhole();
    expect(paint?.diff.hunks).toHaveLength(1);
    expect(paint?.expand?.eof).toBe(true);
    expect(paint?.stageSource?.hunks.length).toBeGreaterThanOrEqual(2);
    const rows = flattenInlineDiff(paint!.diff, {
      gaps: paint!.expand!.gaps,
      eof: paint!.expand!.eof,
    });
    applyOriginalHunkIndex(rows, originalHunkIndexes(paint!.stageSource!));
    const indexes = new Set(
      rows.flatMap((row) =>
        row.kind === 'line' && row.line.kind !== 'context' ? [row.hunkIndex] : [],
      ),
    );
    expect(indexes.size).toBeGreaterThanOrEqual(2);
  });

  it('stays filled after staging another hunk on the demo mixed fixture', () => {
    demoStageHunk(BAYON, DEMO_PARTIAL_HUNK_PATH, 0);
    const paint = paintWhole();
    expect(paint?.diff.hunks).toHaveLength(1);
    expect(paint?.expand?.eof).toBe(true);
    expect(paint?.stageSource?.hunks.length).toBeGreaterThanOrEqual(1);
  });
});
