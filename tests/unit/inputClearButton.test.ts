import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
    expect(clear).toContain('rounded-full bg-surface-raised');
    expect(search).toContain('aria-label="Clear search"');
    expect(search).toContain('border-border bg-surface');
    expect(search).toContain('shadow-sm');
    expect(find).toContain('InputClearButton');
    expect(palette).toContain('InputClearButton');
    expect(welcome).toContain('SearchInput');
    expect(deleteBranches).toContain('SearchInput');
  });
});
