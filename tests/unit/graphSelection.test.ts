import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

describe('graph initial selection', () => {
  it('selects HEAD only when no working copy stands in for an empty selection', () => {
    expect(graphStore).toContain(
      'if (get().selectedOid === null && !showsWorkingCopy(subjectPlace())) {',
    );
    expect(graphStore).toContain(
      'const head = page.commits.find((c) => c.isHead) ?? page.commits[0];',
    );
  });

  it('selectHome prefers WIP when dirty, otherwise the first commit', () => {
    expect(graphStore).toContain('get().select(hasWip ? null : (get().commits[0]?.oid ?? null));');
    expect(graphStore).toContain('set({ pendingScrollIndex: 0 });');
  });

  it('explicit refresh returns selection to home', () => {
    expect(repositoryPage).toContain('useGraph.getState().selectHome();');
    expect(menuHandler).toContain('useGraph.getState().selectHome();');
  });

  it('cold-start tip re-homes to selectHome when first status clears provisional', () => {
    expect(repositoryStore).toContain('const wasProvisional = get().provisional;');
    expect(repositoryStore).toContain('if (wasProvisional) {');
    expect(repositoryStore).toContain(
      'if (selectedOid !== null && selectedOid !== info.headOid) return;',
    );
    expect(repositoryStore).toContain('useGraph.getState().selectHome();');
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
