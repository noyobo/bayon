import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PaneHeader } from '../../packages/design-system/src';

const root = join(import.meta.dir, '../..');

describe('PaneHeader', () => {
  it('uses content height with a shared 6px inset and bottom rule', () => {
    const html = renderToStaticMarkup(
      createElement(PaneHeader, { 'aria-label': 'Commit graph' }, 'Graph'),
    );
    const graph = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/Inspector.tsx'),
      'utf8',
    );
    const rangeDiff = readFileSync(
      join(root, 'apps/desktop/src/features/diff/RangeDiffPanel.tsx'),
      'utf8',
    );

    expect(html).toContain('p-1.5');
    expect(html).not.toContain('h-10');
    expect(html).not.toContain('px-3');
    expect(html).toContain('border-b');
    expect(html).toContain('border-border-subtle');
    expect(html).toContain('bg-transparent');
    expect(html).toContain('aria-label="Commit graph"');
    expect(graph).toContain('<PaneHeader');
    expect(inspector).toContain('<PaneHeader');
    expect(inspector).not.toMatch(/<PaneHeader[^>]*p[xytrbl]?-/);
    expect(rangeDiff.split('<PaneHeader').length - 1).toBe(3);
    expect(rangeDiff).not.toContain('border-border-subtle px-3 py-1.5');
  });

  it('keeps graph rows and column chrome on the same 6px inset', () => {
    const graph = readFileSync(
      join(root, 'apps/desktop/src/features/graph/CommitGraph.tsx'),
      'utf8',
    );
    const row = readFileSync(
      join(root, 'apps/desktop/src/features/graph/GraphRow.tsx'),
      'utf8',
    );
    const wip = readFileSync(
      join(root, 'apps/desktop/src/features/graph/WipRow.tsx'),
      'utf8',
    );

    expect(row).toContain("GRAPH_ROW_INSET_CLASS = 'px-1.5'");
    expect(graph).toContain('GRAPH_ROW_INSET_CLASS');
    expect(row).toContain('GRAPH_ROW_INSET_CLASS');
    expect(wip).toContain('GRAPH_ROW_INSET_CLASS');
  });
});
