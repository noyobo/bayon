import { afterEach, describe, expect, it } from 'bun:test';
import {
  DEMO_BINARY_PATH,
  DEMO_IMAGE_PATH,
  DEMO_SHORT_PATH,
  demoBranches,
  demoClearOperation,
  demoCommitDiff,
  demoCommitInfo,
  demoConflicts,
  demoCreateBranch,
  demoDeleteBranch,
  demoDiscardFile,
  demoFileDiffFor,
  demoHistory,
  demoMerge,
  demoRepo,
  demoRepoAt,
  demoSideLaneMultiDiffOid,
  demoStageAll,
  demoStageFile,
  demoStashCreate,
  demoStashDrop,
  demoStashes,
  demoStashFiles,
  demoStatus,
  demoStatusAt,
  demoTagCreate,
  demoTagDelete,
  demoTags,
  demoUnpushedTags,
  demoUnstageFile,
  resetDemoPartialHunks,
  resetDemoStatus,
} from '../../apps/desktop/src/core/demo';

const ANGKOR = '/Users/demo/projects/angkorgit';
const TEMPLE = '/Users/demo/projects/temple-ui';

afterEach(() => {
  resetDemoStatus();
  resetDemoPartialHunks();
});

describe('demo fixture coverage', () => {
  it('seeds merge conflicts on angkorgit Working Copy + repo.state', () => {
    expect(demoRepo.state).toBe('merge');
    expect(demoConflicts(ANGKOR).length).toBe(2);
    expect(demoStatusAt(ANGKOR).files.some((f) => f.unstaged === 'conflicted')).toBe(true);
    expect(demoConflicts(TEMPLE)).toEqual([]);
    expect(demoStatusAt(TEMPLE).files.every((f) => f.unstaged !== 'conflicted')).toBe(true);
    expect(demoRepoAt(TEMPLE).state).toBe('clean');
  });

  it('covers status kind matrix and binary/image diffs', () => {
    const kinds = new Set(demoStatus.files.flatMap((f) => [f.staged, f.unstaged]).filter(Boolean));
    expect(kinds.has('conflicted')).toBe(true);
    expect(kinds.has('typechange')).toBe(true);
    expect(kinds.has('new')).toBe(true);
    expect(demoStatus.files.some((f) => f.isSubmodule)).toBe(true);
    expect(demoFileDiffFor(DEMO_IMAGE_PATH).isImage).toBe(true);
    expect(demoFileDiffFor(DEMO_BINARY_PATH).isBinary).toBe(true);
    expect(
      demoStatus.files.some((f) => f.path === DEMO_SHORT_PATH && f.unstaged === 'untracked'),
    ).toBe(true);
    const short = demoFileDiffFor(DEMO_SHORT_PATH, false);
    expect(short.status).toBe('new');
    expect(short.hunks[0]?.newLines).toBeLessThan(10);
    expect(demoFileDiffFor(DEMO_SHORT_PATH, true).hunks).toEqual([]);
  });

  it('mutates Working Copy on stage / unstage / discard', () => {
    const path = 'lynx-miniapp/pages/home/index.js';
    demoStageFile(path);
    expect(demoStatus.files.find((f) => f.path === path)).toMatchObject({
      staged: 'modified',
      unstaged: null,
    });
    demoUnstageFile(path);
    expect(demoStatus.files.find((f) => f.path === path)).toMatchObject({
      staged: null,
      unstaged: 'modified',
    });
    expect(demoDiscardFile(path)).toBe(true);
    expect(demoStatus.files.find((f) => f.path === path)).toBeUndefined();
  });

  it('stageAll skips conflicted rows', () => {
    demoStageAll();
    expect(demoStatus.files.filter((f) => f.unstaged === 'conflicted')).toHaveLength(2);
    expect(demoStatus.files.every((f) => f.unstaged === 'conflicted' || f.unstaged == null)).toBe(
      true,
    );
  });

  it('resolves commitInfo by oid and returns multi-file commit diffs', () => {
    const tip = demoHistory({ skip: 0, limit: 1, refs: [] }).commits[0];
    const other = demoHistory({ skip: 3, limit: 1, refs: [] }).commits[0];
    expect(demoCommitInfo(other.oid.slice(0, 8)).oid).toBe(other.oid);
    expect(demoCommitInfo(tip.oid).oid).toBe(tip.oid);
    expect(demoCommitDiff().length).toBeGreaterThanOrEqual(4);
    expect(demoCommitDiff().some((d) => d.isImage)).toBe(true);
    expect(demoCommitDiff().some((d) => d.isBinary)).toBe(true);
    // Side-lane oids get a richer MultiDiff stack.
    const stacked = demoCommitDiff(demoSideLaneMultiDiffOid());
    expect(stacked.length).toBeGreaterThanOrEqual(5);
    expect(stacked.some((d) => d.path.includes('MultiDiffPanel'))).toBe(true);
  });

  it('merge feature/lanes reseeds conflicts; Abort clears them', () => {
    demoClearOperation();
    expect(demoRepo.state).toBe('clean');
    expect(demoMerge('feature/lanes').status).toBe('conflicts');
    expect(demoRepo.state).toBe('merge');
    expect(demoMerge('develop').status).toBe('ok');
    demoClearOperation();
    expect(demoConflicts()).toEqual([]);
  });

  it('mutates tags, stashes, and unpushed tag fixture', () => {
    expect(demoUnpushedTags(ANGKOR)).toEqual(['release-candidate-for-the-big-migration']);
    expect(demoStashFiles(1).length).toBe(2);

    const before = demoTags.length;
    demoTagCreate('v-demo', null, 'demo tag');
    expect(demoTags).toHaveLength(before + 1);
    demoTagDelete('v-demo');
    expect(demoTags).toHaveLength(before);

    const stashCount = demoStashes.length;
    demoStashCreate('temp stash');
    expect(demoStashes).toHaveLength(stashCount + 1);
    demoStashDrop(0);
    expect(demoStashes).toHaveLength(stashCount);
  });

  it('creates local branches from createBranch', () => {
    demoCreateBranch(ANGKOR, 'feature/demo-fixture', null, false);
    expect(demoBranches.some((b) => b.name === 'feature/demo-fixture')).toBe(true);
    demoDeleteBranch('feature/demo-fixture', false, true);
  });
});
