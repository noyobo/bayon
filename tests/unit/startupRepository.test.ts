import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecentRepository } from '@bayon/core';
import { startupRepositoryPath } from '../../apps/desktop/src/features/repository/store';
import { expectOrder } from '../sourceOrder';

const read = (path: string) =>
  readFileSync(join(import.meta.dir, '../../apps/desktop/src', path), 'utf8');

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
  const app = read('app/App.tsx');

  it('keeps the page unmounted until the startup entry is known', () => {
    expect(app).toContain('startupEntry');
    expect(app).toContain('if (!useRepo.getState().provisional) return null');
    expect(app).toContain('startupEntry ? (');
    expect(app).not.toContain('MemoryRouter');
    expect(app).not.toContain("from 'react-router-dom'");
  });

  it('opens /repo or /welcome, never at /', () => {
    expect(app).toContain("enter('/repo')");
    expect(app).toContain("enter('/welcome')");
    expect(app).not.toContain("initialEntries={['/']}");
  });

  it('mounts /repo against the in-flight open instead of awaiting the refresh', () => {
    // The open starts inside resolveStartupOpen and rides out on `opened`.
    const startup = read('app/startupOpen.ts');
    expect(startup).toContain('startupRepositoryPath');
    expectOrder(
      startup,
      'const tipPath = deps.provisionalPath()',
      'const tipOpened = tipPath ? deps.openRepository(tipPath) : null',
    );
    // App mounts the page first and awaits the open after, so `opening` is set.
    expectOrder(app, 'await resolveStartupOpen(', "enter('/repo')", 'await result.opened');
  });

  it('does not use Welcome as the catch-all route', () => {
    expect(app).toContain("page === '/welcome' ? <WelcomePage /> : <RepositoryPage />");
    expect(app).not.toContain('path="*"');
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

  it('logs the first paint once the chrome commits', () => {
    expect(app).toContain('logFirstPaint');
    expect(app).toContain('useLayoutEffect');
    expect(app).toContain('repoReady || startupSettled');
  });

  it('does not treat the boot tip as an already-open repository', () => {
    expect(app).toContain('if (!provisional && (opening === path || repo?.path === path))');
  });
});

describe('first-frame work', () => {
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
    expect(read('features/settings/terminals.ts')).toContain(
      'whenIdle(() => void loadTerminals())',
    );
    expect(read('components/RecentReposDialog.tsx')).toContain('if (!recentReposOpen ||');
  });

  it('asks for the recents and the CLI request in one round trip', () => {
    expect(read('app/startupOpen.ts')).toContain('const [, request] = await Promise.all([');
  });

  it('keeps Diff, Editor, and framer-motion off the boot chunk', () => {
    const layout = read('features/ui/WorkspaceLayout.tsx');
    expect(layout).toContain("import('@/features/diff/DiffPanel')");
    expect(layout).not.toContain("from '@/features/diff/DiffPanel'");
    expect(layout).not.toContain("from '@/features/editor/EditorPanel'");
    expect(app).not.toContain("from 'framer-motion'");
    expect(app).not.toContain('FocusProvider');
    expect(app).not.toContain("from 'react-router-dom'");
    expect(app).toContain("import('@/features/repository/WelcomePage')");
    expect(app).not.toContain("from '@/features/repository/WelcomePage'");
    expect(page).not.toContain("from '@/features/editor/EditorPanel'");
    expect(page).toContain("from '@/features/editor/editorClose'");
    expect(page).toContain("from '@/features/commit/commitShortcut'");
    expect(page).not.toContain("from '@/features/commit/WorkingCopyPanel'");
    const pane = read('features/inspector/WorkingCopyPane.tsx');
    expect(pane).toContain("import('@/features/commit/WorkingCopyPanel')");
    expect(pane).not.toContain("from '@/features/commit/WorkingCopyPanel'");
    const chip = read('components/BranchChip.tsx');
    expect(chip).toContain("import('@/components/SwitchBranchPanel')");
    expect(chip).not.toContain("from '@/components/SwitchBranchPanel'");
  });
});

describe('boot canvas', () => {
  const html = readFileSync(join(import.meta.dir, '../../apps/desktop/index.html'), 'utf8');

  it('paints theme colors and an island shell before the bundle', () => {
    expect(html).toContain("localStorage.getItem('bayon-chrome')");
    expect(html).toContain("localStorage.getItem('bayon-boot-layout')");
    expect(html).toContain('var(--boot-canvas, #0e0b08)');
    expect(html).toContain('var(--boot-island');
    expect(html).toContain('__BAYON_CANVAS__');
    expect(html).toContain('__BAYON_ISLAND__');
    expect(html).toContain('__BAYON_SCHEME__');
    expect(html).toContain('__BAYON_LAYOUT__');
    expect(html).toContain("matchMedia('(prefers-color-scheme: dark)')");
    expect(html).toContain('colorScheme');
    expect(html).toContain("id = 'boot-shell'");
    expect(html).toContain('boot-toolbar');
    expect(html).toContain('boot-island');
    expect(html).not.toContain('className');
    expect(html).not.toContain('lightTheme');
  });
});

describe('boot canvas stylesheet', () => {
  const css = readFileSync(join(import.meta.dir, '../../apps/desktop/src/app/globals.css'), 'utf8');

  it('does not paint body with bg-canvas over the boot canvas', () => {
    // Strip comments first: the rule's own "do not @apply bg-canvas here" note matched.
    const declarations = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(declarations).not.toMatch(/body\s*\{[^}]*@apply[^}]*bg-canvas/);
    expect(css).toContain('var(--boot-canvas, #0e0b08)');
  });

  it('watches Tailwind content only, not src-tauri', () => {
    expect(css).toContain('@import "tailwindcss" source(none);');
    const sources = css.match(/@source .*/g) ?? [];
    expect(sources).toContain('@source "../**/*.{ts,tsx}";');
    expect(sources.join('\n')).not.toContain('src-tauri');
    const rspack = readFileSync(
      join(import.meta.dir, '../../apps/desktop/rspack.config.js'),
      'utf8',
    );
    expect(rspack).toContain("'**/src-tauri/**'");
    expect(rspack).toContain("'**/target/**'");
    expect(rspack).toContain("'**/dist/**'");
  });
});
