import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecentRepository } from '@angkorgit/core';
import { startupRepositoryPath } from '../../apps/desktop/src/features/repository/store';

const recents: RecentRepository[] = [
  { path: '/repos/current', name: 'current', lastOpenedAt: 3 },
  { path: '/repos/other', name: 'other', lastOpenedAt: 2 },
  { path: '/repos/old', name: 'old', lastOpenedAt: 1 },
];

describe('startupRepositoryPath', () => {
  it('restores the most recently active tab', () => {
    expect(startupRepositoryPath(recents, ['/repos/old', '/repos/current'])).toBe('/repos/current');
  });

  it('does not reopen a repository after the workspace tabs were closed', () => {
    expect(startupRepositoryPath(recents, [])).toBeNull();
    expect(startupRepositoryPath(recents, ['/repos/missing'])).toBeNull();
  });
});

describe('startup router gate', () => {
  const app = readFileSync(join(import.meta.dir, '../../apps/desktop/src/app/App.tsx'), 'utf8');

  it('keeps the router unmounted until the startup entry is known', () => {
    expect(app).toContain('startupEntry');
    expect(app).toContain('useState<StartupEntry | null>(null)');
    expect(app).toContain('startupEntry ? (');
    expect(app.indexOf('startupEntry ?')).toBeLessThan(app.indexOf('<MemoryRouter'));
  });

  it('mounts MemoryRouter at /repo or /welcome, never at /', () => {
    expect(app).toContain('initialEntries={[startupEntry]}');
    expect(app).not.toContain("initialEntries={['/']}");
  });

  it('mounts /repo against the in-flight open instead of awaiting the refresh', () => {
    expect(app).toContain('startupRepositoryPath');
    expect(app).toContain("setStartupEntry('/repo')");
    // The open starts before the mount (so `opening` is set), and is awaited after.
    expect(app).toContain('const opened = openRepository(path)');
    const startup = app.slice(app.indexOf('startupRepositoryPath('));
    expect(startup.indexOf('const opened = openRepository(path)')).toBeLessThan(
      startup.indexOf("setStartupEntry('/repo')"),
    );
    expect(startup.indexOf("setStartupEntry('/repo')")).toBeLessThan(
      startup.indexOf('await opened'),
    );
  });

  it('does not use Welcome as the catch-all route', () => {
    expect(app).toContain('StartupFallback');
    expect(app).not.toMatch(/path="\*"\s+element=\{<WelcomePage/);
  });

  it('reveals the native window only after the first UI paint', () => {
    expect(app).toContain('showMainWindow');
    expect(app).toContain('requestAnimationFrame');
  });

  it('leaves the boot shell on screen while the entry is unknown', () => {
    // Definition plus the lazy-route Suspense fallback — never the startup gate,
    // which would cover the boot shell with an empty pane.
    expect(app.match(/StartupSpinner/g)).toHaveLength(2);
  });

  it('drops the boot shell in a layout effect once the chrome commits', () => {
    expect(app).toContain('dismissBootShell');
    expect(app).toContain('useLayoutEffect');
    expect(app).toContain('repoReady || startupSettled');
  });
});

describe('first-frame work', () => {
  const read = (path: string) =>
    readFileSync(join(import.meta.dir, '../../apps/desktop/src', path), 'utf8');
  const app = read('app/App.tsx');
  const page = read('features/repository/RepositoryPage.tsx');

  it('loads the closed overlays after the workspace is on screen', () => {
    for (const src of [app, page]) {
      expect(src).toContain('useAfterPaint');
      expect(src).toContain('lazy(');
    }
    // Neither the app-wide prompts nor the palette/dialogs sit in the boot chunk.
    expect(app).not.toContain("from '@/components/PanelsDialog'");
    expect(page).not.toContain("from '@/components/CommandPalette'");
    expect(page).not.toContain("from '@/features/settings/SettingsDialog'");
  });

  it('keeps editor detection and recents stat-ing off the critical path', () => {
    expect(read('features/settings/editors.ts')).toContain('whenIdle(() => void loadEditors())');
    expect(read('components/RecentReposDialog.tsx')).toContain('if (!recentReposOpen ||');
  });

  it('asks for the recents and the CLI request in one round trip', () => {
    expect(app).toContain('const [, request] = await Promise.all([');
  });
});

describe('boot shell', () => {
  const html = readFileSync(join(import.meta.dir, '../../apps/desktop/index.html'), 'utf8');

  it('paints the workspace layout before the bundle loads', () => {
    expect(html).toContain('id="boot-shell"');
    // Title bar, toolbar island, three panes, status bar.
    expect(html).toContain('class="title"');
    expect(html).toContain('class="toolbar"');
    expect(html).toContain('class="status"');
    expect(html.match(/class="pane"/g)).toHaveLength(3);
  });

  it('blocks in the panes so the handover is not a jump', () => {
    // Pane headers and row rhythm, not three flat rectangles.
    expect(html.match(/class="head"/g)).toHaveLength(3);
    expect(html).toContain('class="rows"');
    expect(html).toContain('repeating-linear-gradient');
    expect(html).toContain('class="chip"');
  });

  it('takes its colors from the persisted theme, with a fallback for first run', () => {
    expect(html).toContain("localStorage.getItem('angkorgit-chrome')");
    for (const token of ['--boot-canvas', '--boot-island', '--boot-fg']) {
      expect(html).toContain(token);
    }
    expect(html).toContain('var(--boot-canvas, #1e150d)');
    expect(html).toContain('hsl(var(--boot-island, 26 22% 9.5%))');
  });
});
