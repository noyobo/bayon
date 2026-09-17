import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PaneHeader } from '../../packages/design-system/src';

const root = join(import.meta.dir, '../..');

describe('PaneHeader', () => {
  it('locks h-10 + px-3 and is used without padding overrides', () => {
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

    expect(html).toContain('h-10');
    expect(html).toContain('px-3');
    expect(html).not.toContain('border-b');
    expect(html).toContain('bg-transparent');
    expect(html).toContain('aria-label="Commit graph"');
    expect(graph).toContain('<PaneHeader');
    expect(inspector).toContain('<PaneHeader');
    expect(inspector).not.toMatch(/<PaneHeader[^>]*px-2/);
  });
});
