import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { graphScopeRefs, isSideLaneOid, layoutGraph } from '@angkorgit/core';
import {
  demoBranches,
  demoCommitDiff,
  demoHistory,
  demoSideLaneMultiDiffOid,
  resetDemoHistory,
} from '../../apps/desktop/src/core/demo';

const root = join(import.meta.dir, '../..');

describe('MultiDiff', () => {
  it('opens only for side-lane commits; current branch keeps Inspector → Diff', () => {
    const store = readFileSync(join(root, 'apps/desktop/src/features/graph/store.ts'), 'utf8');
    const layout = readFileSync(
      join(root, 'apps/desktop/src/features/ui/WorkspaceLayout.tsx'),
      'utf8',
    );
    const panel = readFileSync(
      join(root, 'apps/desktop/src/features/diff/MultiDiffPanel.tsx'),
      'utf8',
    );
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/CommitPane.tsx'),
      'utf8',
    );

    expect(store).toContain('syncMultiDiffForSelection');
    expect(store).toContain('isSideLaneOid');
    expect(store).toContain('openMultiDiff');
    expect(layout).toContain('MultiDiffPanel');
    expect(panel).toContain('.diffCommit(path, oid)');
    expect(panel).toContain('<DiffViewer');
    expect(panel).toContain('Previous file');
    expect(panel).toContain('Next file');
    expect(panel).toContain("combo: '['");
    expect(panel).toContain("combo: ']'");
    expect(panel).toContain('animate-locate');
    expect(panel).toContain('DiffViewToggle');
    expect(panel).toContain('Toggle word diff');
    expect(panel).toContain('Toggle line wrapping');
    expect(panel).toContain('Collapse all');
    expect(panel).toContain('Expand all');
    expect(panel).toContain('<FileLabel');
    expect(panel).not.toContain('<FileTypeIcon');
    expect(panel).not.toContain('<FilePathLabel');
    // Inspector shows empty hint while MultiDiff owns the File dock
    expect(inspector).toContain('inMultiDiff');
    expect(inspector).toContain('Changes are in MultiDiff');
    expect(inspector).toContain('<PaneEmpty');
  });

  it('closes MultiDiff on Esc before single-file Diff', () => {
    const page = readFileSync(
      join(root, 'apps/desktop/src/features/repository/RepositoryPage.tsx'),
      'utf8',
    );
    const esc = page.indexOf("combo: 'escape'");
    const multi = page.indexOf('closeMultiDiff', esc);
    const fileView = page.indexOf('closeCenterDiff', esc);
    expect(multi).toBeGreaterThan(esc);
    expect(fileView).toBeGreaterThan(multi);
  });

  it('demo auto walk seeds a side-lane tip that opens MultiDiff', () => {
    resetDemoHistory();
    const refs = graphScopeRefs(
      { kind: 'auto' },
      { headBranch: 'main', isDetached: false },
      demoBranches,
    );
    const { commits } = demoHistory({ skip: 0, limit: 80, refs });
    const headOid = commits.find((c) => c.isHead)?.oid ?? null;
    const { rows } = layoutGraph(commits, headOid);

    const sideOid = demoSideLaneMultiDiffOid();
    expect(commits.some((c) => c.oid === sideOid)).toBe(true);
    expect(isSideLaneOid(sideOid, rows, headOid)).toBe(true);

    const headOnMain = commits[0]!;
    expect(headOnMain.isHead).toBe(true);
    expect(isSideLaneOid(headOnMain.oid, rows, headOid)).toBe(false);

    const stacked = demoCommitDiff(sideOid);
    expect(stacked.length).toBeGreaterThanOrEqual(5);
    expect(stacked.some((d) => d.path.includes('MultiDiffPanel') && d.status === 'new')).toBe(true);
    expect(stacked.some((d) => d.status === 'deleted' && d.additions === 0)).toBe(true);
    expect(stacked.some((d) => d.status === 'renamed' && d.oldPath)).toBe(true);
    expect(stacked.some((d) => d.status === 'modified' && d.additions > 0 && d.deletions > 0)).toBe(
      true,
    );
    expect(
      stacked.some((d) => d.status === 'modified' && d.additions > 0 && d.deletions === 0),
    ).toBe(true);
    expect(
      stacked.some((d) => d.status === 'modified' && d.deletions > 0 && d.additions === 0),
    ).toBe(true);
  });
});
