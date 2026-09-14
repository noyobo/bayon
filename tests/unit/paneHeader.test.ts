import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('PaneHeader', () => {
  it('locks h-10 + px-3 and is used without padding overrides', () => {
    const src = readFileSync(
      join(root, 'packages/design-system/src/components/PaneHeader.tsx'),
      'utf8',
    );
    const sidebar = readFileSync(
      join(root, 'apps/desktop/src/features/sidebar/Sidebar.tsx'),
      'utf8',
    );
    const graph = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/Inspector.tsx'),
      'utf8',
    );

    expect(src).toContain('export const paneHeaderClass =');
    expect(src).toContain('h-10');
    expect(src).toContain('px-3');
    expect(src).toContain('border-b border-border-subtle');
    expect(sidebar).toContain('<PaneHeader');
    expect(graph).toContain('<PaneHeader');
    expect(inspector).toContain('<PaneHeader');
    expect(sidebar).not.toMatch(/<PaneHeader[^>]*px-2/);
    expect(inspector).not.toMatch(/<PaneHeader[^>]*px-2/);
  });
});
