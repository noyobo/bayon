import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InputClearButton, SearchInput } from '../../packages/design-system/src';

const root = join(import.meta.dir, '../..');

describe('SearchInput / InputClearButton', () => {
  it('SearchInput wraps clear; special fields use InputClearButton alone', () => {
    const clear = renderToStaticMarkup(
      createElement(InputClearButton, { 'aria-label': 'Clear search' }),
    );
    const search = renderToStaticMarkup(
      createElement(SearchInput, {
        value: 'query',
        onChange: () => undefined,
      }),
    );
    const find = readFileSync(
      join(root, 'apps/desktop/src/features/graph/GraphFindBar.tsx'),
      'utf8',
    );
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/PaletteShell.tsx'),
      'utf8',
    );
    const welcome = readFileSync(
      join(root, 'apps/desktop/src/features/repository/WelcomePage.tsx'),
      'utf8',
    );
    const deleteBranches = readFileSync(
      join(root, 'apps/desktop/src/components/deleteBranchesDialog.tsx'),
      'utf8',
    );

    expect(clear).toContain('aria-label="Clear search"');
    expect(clear).toContain('size-4');
    expect(clear).toContain('rounded-pill bg-surface-raised');
    expect(clear).toContain('focus-visible:ring-inset');
    expect(search).toContain('aria-label="Clear search"');
    expect(search).toContain('border-field-border bg-field-bg');
    expect(search).toContain('shadow-raised');
    // The renderer keeps the React prop casing; HTML attribute names are not
    // case-sensitive, so compare lowercased.
    const searchAttrs = search.toLowerCase();
    expect(searchAttrs).toContain('spellcheck="false"');
    expect(searchAttrs).toContain('autocorrect="off"');
    expect(searchAttrs).toContain('autocomplete="off"');
    expect(find).toContain('InputClearButton');
    expect(palette).toContain('InputClearButton');
    expect(palette).toContain('fieldChromeClass');
    expect(palette).toContain('absolute right-1.5 top-1/2 -translate-y-1/2');
    expect(palette).toContain("'pr-7' : 'pr-3'");
    expect(palette).toContain('pl-3');
    expect(welcome).toContain('SearchInput');
    expect(deleteBranches).toContain('SearchInput');
  });

  it('uses inset focus treatment for controls inside Graph Find', () => {
    const find = readFileSync(
      join(root, 'apps/desktop/src/features/graph/GraphFindBar.tsx'),
      'utf8',
    );

    expect(find).toContain('aria-label="Find mode"');
    expect(find).toContain('focus-visible:bg-plate');
    expect(find).toContain('focus-visible:ring-inset');
    expect(find).toContain('focus-visible:outline-none');
  });
});
