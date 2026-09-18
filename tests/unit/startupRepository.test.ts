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

describe('boot shell', () => {
  const html = readFileSync(join(import.meta.dir, '../../apps/desktop/index.html'), 'utf8');

  it('paints the workspace layout before the bundle loads', () => {
    expect(html).toContain('id="boot-shell"');
    // Title bar, toolbar island, three panes, status bar.
    expect(html).toContain('class="title"');
    expect(html).toContain('class="toolbar"');
    expect(html).toContain('class="status"');
    expect(html.match(/<div style="flex: \d+"><\/div>/g) ?? []).toHaveLength(3);
  });

  it('takes its colors from the persisted theme, with a fallback for first run', () => {
    expect(html).toContain("localStorage.getItem('angkorgit-chrome')");
    expect(html).toContain('--boot-canvas');
    expect(html).toContain('--boot-island');
    expect(html).toContain('var(--boot-canvas, #1e150d)');
  });
});
