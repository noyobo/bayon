import { describe, expect, it } from 'bun:test';
import {
  DEMO_EMPTY_REPO_PATH,
  demoBranchesAt,
  demoCommitDiff,
  demoCommitFiles,
  demoHistory,
  demoRemoteList,
  demoRepoAt,
  demoStatusAt,
} from '../../apps/desktop/src/core/demo';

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
    expect(demoRepoAt(DEMO_EMPTY_REPO_PATH).headBranch).toBe('master');
    expect(demoRepoAt(DEMO_EMPTY_REPO_PATH).headOid).toBeNull();
    expect(demoStatusAt(DEMO_EMPTY_REPO_PATH).files).toEqual([]);
    expect(demoBranchesAt(DEMO_EMPTY_REPO_PATH)).toEqual([]);
    expect(demoHistory({ skip: 0, limit: 10, refs: [] }, DEMO_EMPTY_REPO_PATH).commits).toEqual([]);
    expect(demoRemoteList(DEMO_EMPTY_REPO_PATH)).toEqual([]);
    expect(
      demoHistory({ skip: 0, limit: 10, refs: ['refs/heads/master'] }, DEMO_EMPTY_REPO_PATH),
    ).toEqual({ commits: [], hasMore: false, total: 0 });
  });
});
