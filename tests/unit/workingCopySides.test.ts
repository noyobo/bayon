import { describe, expect, it } from 'bun:test';
import {
  DEMO_EMPTY_REPO_PATH,
  demoBranchesAt,
  demoCommitDiff,
  demoCommitFiles,
  demoHistory,
  demoRepoAt,
  demoStatusAt,
} from '../../apps/desktop/src/core/demo';
import {
  sameWorkingCopySide,
  workingCopySides,
} from '../../apps/desktop/src/features/commit/workingCopySides';

describe('workingCopySides', () => {
  const mixed = {
    path: 'src/core/ipc.ts',
    origPath: null,
    staged: 'modified',
    unstaged: 'modified',
  } as const;
  const stagedOnly = {
    path: 'src/features/graph/CommitGraph.tsx',
    origPath: null,
    staged: 'modified',
    unstaged: null,
  } as const;

  it('splits a file that has both sides and highlights only the selected one', () => {
    const sides = workingCopySides([mixed, stagedOnly]);
    expect(sides.map((side) => [side.file.path, side.staged])).toEqual([
      ['src/core/ipc.ts', true],
      ['src/core/ipc.ts', false],
      ['src/features/graph/CommitGraph.tsx', true],
    ]);
    expect(sameWorkingCopySide({ path: 'src/core/ipc.ts', staged: false }, sides[1])).toBe(true);
    expect(sameWorkingCopySide({ path: 'src/core/ipc.ts', staged: false }, sides[0])).toBe(false);
  });
});

describe('demo empty commit', () => {
  it('is on the history page and has no files', () => {
    const page = demoHistory({
      skip: 0,
      limit: 5,
      refs: [],
      search: 'chore: empty commit',
    });
    const commit = page.commits.find((item) => item.summary === 'chore: empty commit');
    expect(commit).toBeTruthy();
    expect(demoCommitDiff(commit!.oid)).toEqual([]);
    expect(demoCommitFiles(commit!.oid)).toEqual([]);
  });
});

describe('demo empty repo', () => {
  it('has no commits, files, or branches', () => {
    expect(demoRepoAt(DEMO_EMPTY_REPO_PATH).headOid).toBeNull();
    expect(demoStatusAt(DEMO_EMPTY_REPO_PATH).files).toEqual([]);
    expect(demoBranchesAt(DEMO_EMPTY_REPO_PATH)).toEqual([]);
    expect(demoHistory({ skip: 0, limit: 10, refs: [] }, DEMO_EMPTY_REPO_PATH).commits).toEqual([]);
  });
});
