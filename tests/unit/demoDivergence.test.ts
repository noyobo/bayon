import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEMO_CLEAN_REPO_PATH,
  DEMO_MISSING_REPO_PATH,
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
    expect(demoStatusAt(BAYON)).toMatchObject({ ahead: 2, behind: 0 });
    expect(demoRepoAt(TEMPLE)).toMatchObject({ name: 'temple-ui', headBranch: 'beta' });
    expect(demoStatusAt(TEMPLE)).toMatchObject({ ahead: 4, behind: 0 });
    expect(demoRepoAt(NOTES)).toMatchObject({ name: 'notes', headBranch: 'main' });
    expect(demoStatusAt(NOTES)).toMatchObject({ ahead: 0, behind: 0 });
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

  it('keeps notes clean while the other openable demo repos have changes', () => {
    expect(demoStatusAt(NOTES).files).toEqual([]);
    expect(demoStatusAt(BAYON).files.length).toBeGreaterThan(0);
    expect(demoStatusAt(TEMPLE).files.length).toBeGreaterThan(0);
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
    expect(demoStatusAt(BAYON)).toMatchObject({ ahead: 2, behind: 0 });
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
