import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('ToggleButton', () => {
  it('lives in design-system and drives toolbar icon toggles', () => {
    const button = readFileSync(
      join(root, 'packages/design-system/src/components/Button.tsx'),
      'utf8',
    );
    const inspector = readFileSync(
      join(root, 'apps/desktop/src/features/inspector/Inspector.tsx'),
      'utf8',
    );
    const diff = readFileSync(join(root, 'apps/desktop/src/features/diff/DiffPanel.tsx'), 'utf8');
    const toolbar = readFileSync(join(root, 'apps/desktop/src/components/Toolbar.tsx'), 'utf8');

    expect(button).toContain('export const ToggleButton');
    expect(button).toContain("iconToggleOnClass = 'text-primary hover:text-primary'");
    expect(button).toContain('aria-pressed={pressed}');
    expect(inspector).toContain('ToggleButton');
    expect(inspector).toContain('pressed={fileFilterOpen}');
    expect(diff).toContain('ToggleButton');
    expect(diff).toContain('pressed={wrapLines}');
    expect(toolbar).toContain('pressed={sidebarOpen}');
    expect(toolbar).not.toContain("!sidebarOpen ? 'text-primary'");
  });
});
