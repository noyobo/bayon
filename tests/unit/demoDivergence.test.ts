import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEMO_BEHIND_REPO_PATH,
  DEMO_CLEAN_REPO_PATH,
  DEMO_COMMIT_LAB_PATH,
  DEMO_DIVERGED_CLEAN_PATH,
  DEMO_LIGHT_DIRTY_PATH,
  DEMO_MISSING_REPO_PATH,
  DEMO_NO_UPSTREAM_PATH,
  DEMO_SYNTAX_REPO_PATH,
  demoBranchesAt,
  demoCheckout,
  demoFetchedAt,
  demoHistory,
  demoRecents,
  demoRepoAt,
  demoStatusAt,
  demoUnpushedOids,
  demoUnpushedTags,
} from '../../apps/desktop/src/core/demo';

const BAYON = '/Users/demo/projects/bayon';
const TEMPLE = '/Users/demo/projects/temple-ui';
const NOTES = DEMO_CLEAN_REPO_PATH;
const GATEWAY = DEMO_MISSING_REPO_PATH;

describe('demo repo divergence fixtures', () => {
  it('gives each openable recent its own HEAD and ahead/behind', () => {
    expect(demoRepoAt(BAYON).headBranch).toBe('main');
    expect(demoStatusAt(BAYON)).toMatchObject({ ahead: 3, behind: 2 });
    expect(demoRepoAt(TEMPLE)).toMatchObject({ name: 'temple-ui', headBranch: 'beta' });
    expect(demoStatusAt(TEMPLE)).toMatchObject({ ahead: 4, behind: 0 });
    expect(demoRepoAt(NOTES)).toMatchObject({ name: 'notes', headBranch: 'main' });
    expect(demoStatusAt(NOTES)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoRepoAt(DEMO_BEHIND_REPO_PATH)).toMatchObject({
      name: 'shop-api',
      headBranch: 'develop',
    });
    expect(demoStatusAt(DEMO_BEHIND_REPO_PATH)).toMatchObject({
      ahead: 0,
      behind: 4,
      files: [],
    });
    expect(demoRepoAt(DEMO_DIVERGED_CLEAN_PATH)).toMatchObject({
      name: 'landing',
      headBranch: 'main',
    });
    expect(demoStatusAt(DEMO_DIVERGED_CLEAN_PATH)).toMatchObject({
      ahead: 3,
      behind: 2,
      files: [],
    });
    expect(demoRepoAt(DEMO_NO_UPSTREAM_PATH)).toMatchObject({
      name: 'spike',
      headBranch: 'feature/diff-viewer',
    });
    expect(demoStatusAt(DEMO_NO_UPSTREAM_PATH)).toMatchObject({
      ahead: 0,
      behind: 0,
      files: [],
    });
  });

  it('keeps the missing recent as a recents row with no git snapshot', () => {
    expect(demoRecents.some((r) => r.path === GATEWAY && r.name === 'api-gateway')).toBe(true);
    expect(demoRepoAt(GATEWAY)).toMatchObject({
      name: 'api-gateway',
      headBranch: null,
      headOid: null,
    });
    expect(demoStatusAt(GATEWAY)).toEqual({ files: [], branch: null, ahead: 0, behind: 0 });
    expect(demoBranchesAt(GATEWAY)).toEqual([]);
    expect(demoHistory({ skip: 0, limit: 10, refs: [] }, GATEWAY).commits).toEqual([]);
    expect(demoUnpushedOids(GATEWAY)).toEqual([]);
    expect(demoUnpushedTags(GATEWAY)).toEqual([]);
    expect(demoFetchedAt(GATEWAY)).toBe(0);
  });

  it('covers dirty / conflicted / light / clean / syntax working trees across recents', () => {
    expect(demoStatusAt(NOTES).files).toEqual([]);
    expect(demoStatusAt(BAYON).files.some((f) => f.unstaged === 'conflicted')).toBe(true);
    expect(demoStatusAt(TEMPLE).files.length).toBeGreaterThan(0);
    expect(demoStatusAt(TEMPLE).files.every((f) => f.unstaged !== 'conflicted')).toBe(true);
    expect(demoStatusAt(DEMO_LIGHT_DIRTY_PATH).files).toHaveLength(3);
    expect(demoStatusAt(DEMO_LIGHT_DIRTY_PATH)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoStatusAt(DEMO_SYNTAX_REPO_PATH).files).toHaveLength(18);
    expect(demoStatusAt(DEMO_SYNTAX_REPO_PATH)).toMatchObject({ ahead: 0, behind: 0 });
    expect(demoStatusAt(DEMO_COMMIT_LAB_PATH).files).toEqual([]);
    expect(demoStatusAt(DEMO_COMMIT_LAB_PATH)).toMatchObject({ ahead: 0, behind: 0 });
  });

  it('lists the demo recents covering the sync matrix, the empty repo, and the labs', () => {
    expect(demoRecents.map((r) => r.name)).toEqual([
      'protected-branch',
      'push-hook',
      'post-hook',
      'other-project',
      'bayon',
      'temple-ui',
      'shop-api',
      'landing',
      'empty',
      'notes',
      'handbook',
      'discard-lab',
      'rebase-lab',
      'syntax-lab',
      'commit-lab',
      'spike',
      'api-gateway',
      'angkorgit',
    ]);
  });

  it('marks the path HEAD on the branch list', () => {
    expect(demoBranchesAt(TEMPLE).find((b) => b.name === 'beta')?.isHead).toBe(true);
    expect(demoBranchesAt(TEMPLE).find((b) => b.name === 'main')?.isHead).toBe(false);
  });

  it('follows checkout so the status bar numbers change', () => {
    demoCheckout(BAYON, 'develop');
    expect(demoRepoAt(BAYON).headBranch).toBe('develop');
    expect(demoStatusAt(BAYON)).toMatchObject({ ahead: 0, behind: 4 });
    demoCheckout(BAYON, 'feature/diff-viewer');
    expect(demoStatusAt(BAYON)).toMatchObject({ ahead: 0, behind: 0 });
    demoCheckout(BAYON, 'main');
    expect(demoStatusAt(BAYON)).toMatchObject({ ahead: 3, behind: 2 });
  });

  it('seeds a last-fetched time in the past', () => {
    expect(demoFetchedAt(BAYON)).toBeLessThan(Date.now() / 1000);
    expect(demoFetchedAt(NOTES)).toBeLessThan(demoFetchedAt(BAYON));
  });

  it('treats notes as fully synced', () => {
    expect(demoUnpushedOids(NOTES)).toEqual([]);
    expect(demoUnpushedTags(NOTES)).toEqual([]);
  });

  it('demo IPC reads status and branches from the path', () => {
    const src = readFileSync(join(import.meta.dir, '../../apps/desktop/src/core/ipc.ts'), 'utf8');
    expect(src).toContain('demoStatusAt(path)');
    expect(src).toContain('demoBranchesAt(path)');
    expect(src).toContain('seedDemoFetched(path)');
    expect(src).toContain('demoCheckout(path, name)');
    expect(src).toContain('DEMO_MISSING_REPO_PATH');
  });
});
