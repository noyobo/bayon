import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('multi-remote push and pull', () => {
  it('lists Push to / Pull from / Fetch from on the toolbar and in the command palette', () => {
    const root = join(import.meta.dir, '../..');
    const toolbar = readFileSync(join(root, 'apps/desktop/src/components/Toolbar.tsx'), 'utf8');
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    const demo = readFileSync(join(root, 'apps/desktop/src/core/demo.ts'), 'utf8');
    expect(demo).toContain("name: 'upstream'");
    expect(demo).toContain('https://github.com/demo/angkorgit.git');
    expect(demo).toContain('git@github.com:cheat2001/angkorgit.git');
    expect(toolbar).toContain('remotes.length > 1');
    expect(toolbar).toContain('Push to ${remote.name}');
    expect(toolbar).toContain('Pull from ${remote.name}');
    expect(toolbar).toContain('Fetch from ${remote.name}');
    expect(palette).toContain('label={`Push to ${remote.name}`}');
    expect(palette).toContain('label={`Pull from ${remote.name}`}');
    expect(palette).toContain('label={`Fetch from ${remote.name}`}');
    expect(palette).toContain('remote: remote.name');
    const fetchAll = palette.slice(
      Math.max(0, palette.indexOf('Fetch from all remotes') - 180),
      palette.indexOf('Fetch from all remotes'),
    );
    expect(fetchAll).not.toContain('remotes.length > 1');
    expect(palette).toContain('Fetch from all remotes');
    expect(palette).toContain('fetchAllOperation');
    expect(palette).toContain('Force push');
    expect(palette).toContain("label: 'Push (force)'");
    expect(palette).toContain('Publish branch');
    expect(palette).toContain('Sync');
    expect(palette).toContain('syncOperation');
  });
});
