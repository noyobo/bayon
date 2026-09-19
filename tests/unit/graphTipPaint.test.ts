import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('Graph tip paint stays off Find / Hover / ops', () => {
  it('does not static-import deferred Graph UX from the boot shell', () => {
    const graph = read('apps/desktop/src/features/graph/CommitGraph.tsx');
    const row = read('apps/desktop/src/features/graph/GraphRow.tsx');
    const tipGate = read('apps/desktop/src/features/graph/CommitHoverTipLazy.tsx');

    expect(graph).not.toMatch(/import \{[^}]*GraphFindBar/);
    expect(graph).not.toMatch(/from ['"]\.\/GraphFindBar['"]/);
    expect(graph).toContain("import('./GraphFindBar')");
    expect(graph).toContain('whenIdle');

    expect(graph).not.toMatch(/^import \{[^}]*confirmDialog/m);
    expect(graph).toContain("import type { ConfirmOptions } from '@/components/confirm'");
    expect(graph).toContain("import('@/components/confirm')");
    expect(graph).not.toMatch(/^import \{[^}]*pushOperation/m);
    expect(graph).toContain('import type { OperationContext }');
    expect(graph).toContain("import('@/features/repository/operations')");

    expect(graph).not.toMatch(/from ['"]\.\/CommitDragGhost['"]/);
    expect(graph).toContain("import('./CommitDragGhost')");

    expect(row).not.toContain("from '@/features/graph/CommitHoverCard'");
    expect(row).toContain("from '@/features/graph/CommitHoverTipLazy'");
    expect(tipGate).toContain("import('./CommitHoverCard')");
    expect(tipGate).toContain('whenIdle');
  });
});
