import { afterEach, describe, expect, it } from 'bun:test';
import {
  DEMO_PARTIAL_HUNK_PATH,
  demoFileDiffFor,
  demoStageHunk,
  demoStatus,
  demoUnstageHunk,
  resetDemoPartialHunks,
} from '../../apps/desktop/src/core/demo';

afterEach(() => {
  resetDemoPartialHunks();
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
    demoStageHunk(DEMO_PARTIAL_HUNK_PATH, 1);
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
    demoUnstageHunk(DEMO_PARTIAL_HUNK_PATH, 0);
    const staged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, true);
    const unstaged = demoFileDiffFor(DEMO_PARTIAL_HUNK_PATH, false);
    expect(staged.hunks).toHaveLength(0);
    expect(unstaged.hunks).toHaveLength(3);
    const file = demoStatus.files.find((f) => f.path === DEMO_PARTIAL_HUNK_PATH);
    expect(file?.staged).toBeNull();
    expect(file?.unstaged).toBe('modified');
  });
});
