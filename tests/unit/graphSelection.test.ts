import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const graphStore = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/graph/store.ts'),
  'utf8',
);
const repositoryPage = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/repository/RepositoryPage.tsx'),
  'utf8',
);
const menuHandler = readFileSync(
  join(import.meta.dir, '../../apps/desktop/src/features/menu/menuHandler.ts'),
  'utf8',
);

describe('graph initial selection', () => {
  it('selects the first commit only when the working tree is clean', () => {
    expect(graphStore).toContain(
      'if (get().selectedOid === null && useRepo.getState().status?.files.length === 0) {\n          get().select(page.commits[0]?.oid ?? null);\n        }',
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
});
