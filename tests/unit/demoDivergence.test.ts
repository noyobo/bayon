import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  demoBranchesAt,
  demoCheckout,
  demoFetchedAt,
  demoRepoAt,
  demoStatusAt,
} from '../../apps/desktop/src/core/demo';

const ANGKOR = '/Users/demo/projects/angkorgit';
const TEMPLE = '/Users/demo/projects/temple-ui';
const GATEWAY = '/Users/demo/work/api-gateway';

describe('demo repo divergence fixtures', () => {
  it('gives each recent its own HEAD and ahead/behind', () => {
    expect(demoRepoAt(ANGKOR).headBranch).toBe('main');
    expect(demoStatusAt(ANGKOR)).toMatchObject({ ahead: 2, behind: 0 });
    expect(demoRepoAt(TEMPLE)).toMatchObject({ name: 'temple-ui', headBranch: 'beta' });
    expect(demoStatusAt(TEMPLE)).toMatchObject({ ahead: 4, behind: 0 });
    expect(demoRepoAt(GATEWAY)).toMatchObject({ name: 'api-gateway', headBranch: 'develop' });
    expect(demoStatusAt(GATEWAY)).toMatchObject({ ahead: 0, behind: 4 });
  });

  it('keeps api-gateway clean while the other demo repos have changes', () => {
    expect(demoStatusAt(GATEWAY).files).toEqual([]);
    expect(demoStatusAt(ANGKOR).files.length).toBeGreaterThan(0);
    expect(demoStatusAt(TEMPLE).files.length).toBeGreaterThan(0);
  });

  it('marks the path HEAD on the branch list', () => {
    expect(demoBranchesAt(TEMPLE).find((b) => b.name === 'beta')?.isHead).toBe(true);
    expect(demoBranchesAt(TEMPLE).find((b) => b.name === 'main')?.isHead).toBe(false);
  });

  it('follows checkout so the status bar numbers change', () => {
    demoCheckout(ANGKOR, 'develop');
    expect(demoRepoAt(ANGKOR).headBranch).toBe('develop');
    expect(demoStatusAt(ANGKOR)).toMatchObject({ ahead: 0, behind: 4 });
    demoCheckout(ANGKOR, 'feature/diff-viewer');
    expect(demoStatusAt(ANGKOR)).toMatchObject({ ahead: 0, behind: 0 });
    demoCheckout(ANGKOR, 'main');
    expect(demoStatusAt(ANGKOR)).toMatchObject({ ahead: 2, behind: 0 });
  });

  it('seeds a last-fetched time in the past', () => {
    expect(demoFetchedAt(ANGKOR)).toBeLessThan(Date.now() / 1000);
    expect(demoFetchedAt(GATEWAY)).toBeLessThan(demoFetchedAt(ANGKOR));
  });

  it('demo IPC reads status and branches from the path', () => {
    const src = readFileSync(join(import.meta.dir, '../../apps/desktop/src/core/ipc.ts'), 'utf8');
    expect(src).toContain('demoStatusAt(path)');
    expect(src).toContain('demoBranchesAt(path)');
    expect(src).toContain('seedDemoFetched(path)');
    expect(src).toContain('demoCheckout(path, name)');
  });
});
