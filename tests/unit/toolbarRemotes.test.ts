import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sliceBetween } from '../sourceOrder';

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
    expect(demo).toContain('https://github.com/demo/bayon.git');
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

    const fetchMenu = sliceBetween(toolbar, 'aria-label="Fetch"', 'aria-label="Pull"');
    const pushMenu = sliceBetween(toolbar, 'aria-label="Push"', 'Create branch');
    expect(fetchMenu).toContain("label: 'Fetch tags'");
    expect(pushMenu).not.toContain("label: 'Fetch tags'");
  });

  it('warns on the Push button when the branch diverged and needs a force push', () => {
    const root = join(import.meta.dir, '../..');
    const toolbar = readFileSync(join(root, 'apps/desktop/src/components/Toolbar.tsx'), 'utf8');
    const demo = readFileSync(join(root, 'apps/desktop/src/core/demo.ts'), 'utf8');
    // Diverged = published, ahead, and behind the upstream.
    expect(toolbar).toContain(
      'const diverged = !unpublished && pushCount > 0 && (status?.behind ?? 0) > 0',
    );
    // Force-push cue: danger badge + explicit hint line.
    expect(toolbar).toContain("tone={diverged ? 'danger' : 'primary'}");
    expect(toolbar).toContain('Force push required');
    // Demo fixture reaches the diverged shape so `bun run dev` renders the cue.
    expect(demo).toContain('ahead: 3,');
    expect(demo).toContain('behind: 2,');
  });

  it('shows busy on the action icon, not a right-gutter spinner', () => {
    const root = join(import.meta.dir, '../..');
    const toolbar = readFileSync(join(root, 'apps/desktop/src/components/Toolbar.tsx'), 'utf8');
    const statusBar = readFileSync(join(root, 'apps/desktop/src/components/StatusBar.tsx'), 'utf8');
    expect(toolbar).toContain("busy?.startsWith('Fetch')");
    expect(toolbar).toContain("busy?.startsWith('Pull') ? <Spinner />");
    expect(toolbar).toContain("busy?.startsWith('Push') ? <Spinner />");
    expect(toolbar).toContain("busy === 'Pop stash' ? <Spinner />");
    expect(toolbar).not.toContain('{busy}…');
    expect(statusBar).toContain("busy?.startsWith('Fetch')");
    expect(statusBar).toContain('data-testid="status-bar-busy"');
    expect(statusBar).toContain('{busy}…');
  });
});
