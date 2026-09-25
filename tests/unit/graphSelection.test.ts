import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { selectionAfterRefresh } from '../../apps/desktop/src/features/graph/subjectFollow';
import { sliceBetween } from '../sourceOrder';

const graphStore = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/graph/store.ts'),
  'utf8',
);
const repositoryPage = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/repository/RepositoryPage.tsx'),
  'utf8',
);
const repositoryStore = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/repository/store.ts'),
  'utf8',
);
const menuHandler = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/menu/menuHandler.ts'),
  'utf8',
);
const subjectFollow = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/graph/subjectFollow.ts'),
  'utf8',
);
const repoSession = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/repository/repoSession.ts'),
  'utf8',
);
const commitGraph = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/graph/CommitGraph.tsx'),
  'utf8',
);

describe('graph initial selection', () => {
  it('selects HEAD only when no working copy stands in for an empty selection', () => {
    expect(graphStore).toContain(
      'if (get().selectedOid === null && !showsWorkingCopy(subjectPlace())) {',
    );
    expect(graphStore).toContain(
      'const head = page.commits.find((c) => c.isHead) ?? page.commits[0];',
    );
  });

  it('selectHome lands on the first commit', () => {
    expect(subjectFollow).toContain('select(get().commits[0]?.oid ?? null);');
    expect(subjectFollow).toContain('set({ pendingScrollIndex: 0 });');
  });

  it('explicit refresh keeps the current commit', () => {
    expect(repositoryPage).toContain('useGraph.getState().keepSelection();');
    expect(menuHandler).toContain('useGraph.getState().keepSelection();');
    const refreshAll = sliceBetween(repositoryPage, 'const refreshAll', 'useShortcuts([');
    expect(refreshAll).not.toContain('selectHome');
  });

  it('refresh lands on HEAD when the selected commit is gone', () => {
    const behind = [
      { oid: 'incoming', isHead: false },
      { oid: 'head', isHead: true },
    ];
    expect(selectionAfterRefresh(behind, 'head').oid).toBe('head');
    expect(selectionAfterRefresh(behind, 'head').scrollIndex).toBeNull();
    expect(selectionAfterRefresh(behind, 'rewritten')).toEqual({ oid: 'head', scrollIndex: 1 });
    expect(selectionAfterRefresh(behind, null)).toEqual({ oid: null, scrollIndex: null });
    expect(selectionAfterRefresh(behind, 'stash', ['stash'])).toEqual({
      oid: 'stash',
      scrollIndex: null,
    });
    expect(selectionAfterRefresh([], 'gone')).toEqual({ oid: null, scrollIndex: null });
    expect(selectionAfterRefresh([{ oid: 'only', isHead: false }], 'gone')).toEqual({
      oid: 'only',
      scrollIndex: 0,
    });
  });

  it('a skipped pull does not toast success', () => {
    const act = sliceBetween(commitGraph, 'const act = async', 'const pushBranch');
    expect(act).toContain('if (!graphActionAnnounces(result)) return;');
    const pull = sliceBetween(
      commitGraph,
      'void act(`Pull ${refMenu.ref.shorthand}`',
      'void pushBranch',
    );
    expect(pull).toContain('return runRepositoryNetworkOperation(');
    expect(pull).not.toContain('settled');
  });

  it('cold-start tip re-homes to selectHome when first status clears provisional', () => {
    expect(repositoryStore).toContain('const wasProvisional = get().provisional;');
    expect(repositoryStore).toContain('if (wasProvisional) {');
    expect(repositoryStore).toContain('rehomeAfterProvisional(info, useGraph.getState());');
    expect(repoSession).toContain(
      'if (graph.selectedOid !== null && graph.selectedOid !== info.headOid) return;',
    );
    expect(repoSession).toContain('graph.selectHome();');
    // Watcher status must not steal mid-session selection. Scope to the action body:
    // `refreshStatus:` also names the interface field, hundreds of lines earlier.
    const refreshStatus = sliceBetween(
      repositoryStore,
      'refreshStatus: async () => {',
      '  setBusy:',
    );
    expect(refreshStatus).not.toContain('selectHome');
  });
});
