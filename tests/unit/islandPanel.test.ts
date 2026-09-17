import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IslandPanel } from '../../packages/design-system/src';

describe('IslandPanel', () => {
  it('renders the island routing and chrome contract', () => {
    const html = renderToStaticMarkup(
      createElement(
        IslandPanel,
        {
          islandId: 'graph',
          label: 'Commit graph',
          defaultActive: true,
          className: 'custom-layout',
        },
        'Graph',
      ),
    );

    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Commit graph"');
    expect(html).toContain('data-island="true"');
    expect(html).toContain('data-island-id="graph"');
    expect(html).toContain('data-island-default="true"');
    expect(html).toContain('relative isolate');
    expect(html).toContain('rounded-island');
    expect(html).toContain('bg-island');
    expect(html).toContain('shadow-island');
    expect(html).toContain('custom-layout');
  });
});
