import { afterEach, describe, expect, it } from 'bun:test';
import { commitInclusionState } from '@bayon/core';
import {
  DEMO_PAIR_PATH,
  DEMO_PARTIAL_HUNK_PATH,
  demoFileDiffFor,
  demoStageFile,
  demoStageHunk,
  demoStatus,
  demoUnstageFile,
  demoUnstageHunk,
  resetDemoHunkStages,
  resetDemoPartialHunks,
} from '../../apps/desktop/src/core/demo';

const BAYON = '/Users/demo/projects/bayon';

afterEach(() => {
  resetDemoPartialHunks();
  resetDemoHunkStages();
  const pair = demoStatus.files.find((f) => f.path === DEMO_PAIR_PATH);
  if (pair) {
    pair.staged = null;
    pair.unstaged = 'modified';
  }
});

describe('demo partial hunk fixture', () => {
  it('starts with the later hunk staged and the others unstaged', () => {
    const staged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true);
    const unstaged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false);
    expect(staged.hunks).toHaveLength(1);
    expect(unstaged.hunks).toHaveLength(2);
    expect(staged.hunks[0]?.oldStart).toBeGreaterThan(unstaged.hunks[0]?.oldStart ?? 0);
    expect(staged.hunks[0]?.oldStart).toBeLessThan(unstaged.hunks[1]?.oldStart ?? 0);
    expect(staged.hunks[0]?.lines.some((l) => l.content.includes('demoStageHunk'))).toBe(true);
    const file = demoStatus.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
    expect(file?.staged).toBe('modified');
    expect(file?.unstaged).toBe('modified');
  });

  it('stages a later remaining hunk without hiding the already-staged one', () => {
    demoStageHunk(BAYON, DEMO_PARTIAL_HUNK_PATH, 1);
    const staged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true);
    const unstaged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false);
    expect(staged.hunks).toHaveLength(2);
    expect(unstaged.hunks).toHaveLength(1);
    expect(staged.hunks.some((h) => h.lines.some((l) => l.content.includes('demoStageHunk')))).toBe(
      true,
    );
    expect(
      staged.hunks.some((h) => h.lines.some((l) => l.content.includes('demoPartialFileDiff'))),
    ).toBe(true);
    expect(unstaged.hunks[0]?.lines.some((l) => l.content.includes('delay'))).toBe(true);
    const file = demoStatus.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
    expect(file?.staged).toBe('modified');
    expect(file?.unstaged).toBe('modified');
  });

  it('unstages the later hunk and leaves the file mixed', () => {
    demoUnstageHunk(BAYON, DEMO_PARTIAL_HUNK_PATH, 0);
    const staged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true);
    const unstaged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false);
    expect(staged.hunks).toHaveLength(0);
    expect(unstaged.hunks).toHaveLength(3);
    const file = demoStatus.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
    expect(file?.staged).toBeNull();
    expect(file?.unstaged).toBe('modified');
  });

  it('stages one hunk and leaves the file checkbox half-checked', () => {
    const file = demoStatus.files.find((f) => f.path === DEMO_PAIR_PATH);
    expect(commitInclusionState(file ? [file] : [])).toBe(false);
    demoStageHunk(BAYON, DEMO_PAIR_PATH, 0);
    expect(commitInclusionState(file ? [file] : [])).toBe('indeterminate');
    expect(demoFileDiffFor(DEMO_PAIR_PATH, true).hunks).toHaveLength(1);
    expect(demoFileDiffFor(DEMO_PAIR_PATH, false).hunks).toHaveLength(1);
    demoStageHunk(BAYON, DEMO_PAIR_PATH, 0);
    expect(commitInclusionState(file ? [file] : [])).toBe(true);
    expect(demoFileDiffFor(DEMO_PAIR_PATH, false).hunks).toHaveLength(0);
    demoUnstageFile(BAYON, DEMO_PAIR_PATH);
    expect(commitInclusionState(file ? [file] : [])).toBe(false);
    expect(demoFileDiffFor(DEMO_PAIR_PATH, true).hunks).toHaveLength(0);
    demoStageFile(BAYON, DEMO_PAIR_PATH);
    expect(commitInclusionState(file ? [file] : [])).toBe(true);
    expect(demoFileDiffFor(DEMO_PAIR_PATH, true).hunks).toHaveLength(2);
  });

  it('staging the partial file checks every hunk, unstaging clears them', () => {
    demoStageFile(BAYON, DEMO_PARTIAL_HUNK_PATH);
    const staged = demoStatus.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
    expect(commitInclusionState(staged ? [staged] : [])).toBe(true);
    expect(demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true).hunks).toHaveLength(3);
    expect(demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false).hunks).toHaveLength(0);
    demoUnstageFile(BAYON, DEMO_PARTIAL_HUNK_PATH);
    const open = demoStatus.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
    expect(commitInclusionState(open ? [open] : [])).toBe(false);
    expect(demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true).hunks).toHaveLength(0);
    expect(demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false).hunks).toHaveLength(3);
  });
});
