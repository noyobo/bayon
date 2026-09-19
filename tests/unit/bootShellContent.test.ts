import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bootShellContent } from '../../apps/desktop/src/app/bootShellContent';

describe('bootShellContent', () => {
  it('returns nulls when there is no tip', () => {
    expect(bootShellContent(null)).toEqual({
      repoLabel: null,
      branchLabel: null,
      tipOid: null,
      tipSummary: null,
      tipAuthor: null,
    });
    expect(bootShellContent({ path: '/r', tip: null })).toEqual({
      repoLabel: null,
      branchLabel: null,
      tipOid: null,
      tipSummary: null,
      tipAuthor: null,
    });
  });

  it('fills repo, branch, and tip from the stamp', () => {
    expect(
      bootShellContent({
        path: '/repos/angkorgit',
        info: { name: 'angkorgit', headBranch: 'main', isDetached: false },
        tip: {
          shortOid: 'abcdef12',
          summary: 'Tip Frame trusts boot stamp',
          author: { name: 'Ada' },
        },
      }),
    ).toEqual({
      repoLabel: 'angkorgit',
      branchLabel: 'main',
      tipOid: 'abcdef1',
      tipSummary: 'Tip Frame trusts boot stamp',
      tipAuthor: 'Ada',
    });
  });

  it('falls back to path basename and Detached', () => {
    expect(
      bootShellContent({
        path: '/Users/me/code/my-repo',
        info: { name: '', headBranch: null, isDetached: true },
        tip: { shortOid: 'deadbeef', summary: '', author: { name: '' } },
      }),
    ).toEqual({
      repoLabel: 'my-repo',
      branchLabel: 'Detached',
      tipOid: 'deadbee',
      tipSummary: 'deadbee',
      tipAuthor: null,
    });
  });

  it('truncates long summaries', () => {
    const long = 'x'.repeat(100);
    const labels = bootShellContent({
      path: '/r',
      info: { name: 'r', headBranch: 'main' },
      tip: { shortOid: 'abc', summary: long, author: { name: 'A' } },
    });
    expect(labels.tipSummary?.length).toBe(80);
    expect(labels.tipSummary?.endsWith('…')).toBe(true);
  });

  it('index.html paints tip above a transparent #root and reveals after shell', () => {
    const html = readFileSync(join(import.meta.dir, '../../apps/desktop/index.html'), 'utf8');
    expect(html).toContain('__ANGKOR_BOOT__');
    expect(html).toContain('boot-tip-row');
    expect(html).toContain('shortOid');
    expect(html).toContain('headBranch');
    expect(html).toContain('boot-toolbar-label');
    expect(html).toContain('reveal_main_window');
    expect(html).toContain('__TAURI_INTERNALS__');
    // Retry if internals are late — do not wait only on React showMainWindow.
    expect(html).toContain('setTimeout(attempt, 25)');
    // Shell above root; root must not cover tip with an opaque boot canvas.
    expect(html).toMatch(/#boot-shell\s*\{[^}]*z-index:\s*2/s);
    expect(html).toMatch(/#root\s*\{[^}]*background:\s*transparent/s);
    expect(html).toContain('standard: { graph: 28, inspector: 24, diff: 48 }');
    expect(html).toContain("layout.mode === 'desktop'");
    expect(html).toMatch(/d\.left|changesLeft/);
    // Still stamp tip only — no invented WIP / FileStatus.
    expect(html).not.toContain('FileStatus');
    expect(html).not.toContain('Working Copy');
    // 直出: no brand splash on the boot path.
    expect(html).not.toContain('SplashScreen');
    expect(html).not.toContain('logo-draw');
    // Island skeleton contrast (angkor-dusk swatch).
    expect(html).toContain("DEFAULT_ISLAND_DARK = '#1e1813'");
    expect(html).toContain('sameHex(island, bg)');
  });

  it('globals.css keeps #root transparent during boot', () => {
    const css = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/app/globals.css'),
      'utf8',
    );
    expect(css).toMatch(/#root\s*\{[^}]*background:\s*transparent/s);
    // Boot canvas stays on html/body only — not on #root with the shell.
    const rootBlock = css.match(/#root\s*\{[^}]+\}/s)?.[0] ?? '';
    expect(rootBlock).not.toContain('--boot-canvas');
  });

  it('cold start stays 直出: no SplashScreen, no logo veil on tip path', () => {
    const app = readFileSync(join(import.meta.dir, '../../apps/desktop/src/app/App.tsx'), 'utf8');
    const repoPage = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/features/repository/RepositoryPage.tsx'),
      'utf8',
    );
    expect(app).not.toContain('SplashScreen');
    expect(app).not.toMatch(/splash/i);
    expect(app).toContain('showMainWindow');
    expect(repoPage).toContain('tip frame is already the workspace');
    expect(repoPage).not.toContain('logo-draw-loop');
    expect(repoPage).not.toContain('animated="loop"');
  });
});
