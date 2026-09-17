import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('SearchInput / InputClearButton', () => {
  it('SearchInput wraps clear; special fields use InputClearButton alone', () => {
    const input = readFileSync(
      join(root, 'packages/design-system/src/components/Input.tsx'),
      'utf8',
    );
    const search = readFileSync(
      join(root, 'packages/design-system/src/components/SearchInput.tsx'),
      'utf8',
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

    expect(input).toContain('export function InputClearButton');
    expect(input).toContain('rounded-full bg-surface-raised');
    expect(search).toContain('export const SearchInput');
    expect(search).toContain('InputClearButton');
    expect(search).toContain('border-border bg-surface');
    expect(search).toContain('shadow-sm');
    expect(search).toContain('focus-visible:border-primary/80');
    expect(search).toContain('focus-visible:ring-4');
    expect(search).toContain('focus-visible:ring-primary/15');
    expect(search).not.toContain('ring-inset');
    expect(find).toContain('InputClearButton');
    expect(palette).toContain('InputClearButton');
    expect(welcome).toContain('SearchInput');
    expect(welcome).toContain('w-80 shrink-0');
    expect(deleteBranches).toContain('SearchInput');
  });
});
