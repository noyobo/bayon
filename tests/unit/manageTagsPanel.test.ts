import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../..');

describe('ManageTagsPanel', () => {
  it('wires palette open state and data attribute for automation', () => {
    const panel = readFileSync(
      join(root, 'apps/desktop/src/components/ManageTagsPanel.tsx'),
      'utf8',
    );
    const store = readFileSync(join(root, 'apps/desktop/src/features/ui/store.ts'), 'utf8');
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );

    expect(store).toContain('tagsPanelOpen');
    expect(store).toContain('setTagsPanelOpen');
    expect(panel).toContain('data-tags-panel-open');
    expect(panel).toContain('Manage tags');
    expect(panel).toContain('Push to');
    expect(panel).toContain('Delete tag');
    expect(panel).toContain('Delete tag locally and remotely');
    expect(panel).toContain('TagMinus');
    expect(panel).not.toContain('Trash2');
    expect(palette).toContain('Manage tags…');
    expect(palette).toContain('setTagsPanelOpen(true)');
  });
});
