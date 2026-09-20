import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flashMenu } from '../../apps/desktop/src/shared/menuFlash';

const root = join(import.meta.dir, '../..');

describe('menu flash', () => {
  afterEach(() => {
    document.documentElement.classList.remove('reduce-motion');
    document.body.replaceChildren();
  });

  it('adds animate-menu-flash on the tagged control', () => {
    const btn = document.createElement('button');
    btn.setAttribute('data-menu-flash', 'refresh');
    document.body.append(btn);

    flashMenu('refresh');
    expect(btn.classList.contains('animate-menu-flash')).toBe(true);
  });

  it('skips under reduce-motion', () => {
    document.documentElement.classList.add('reduce-motion');
    const btn = document.createElement('button');
    btn.setAttribute('data-menu-flash', 'fetch');
    document.body.append(btn);

    flashMenu('fetch');
    expect(btn.classList.contains('animate-menu-flash')).toBe(false);
  });

  it('wires toolbar tags and shortcut calls (not locate)', () => {
    const helper = readFileSync(join(root, 'apps/desktop/src/shared/menuFlash.ts'), 'utf8');
    const toolbar = readFileSync(join(root, 'apps/desktop/src/components/Toolbar.tsx'), 'utf8');
    const page = readFileSync(
      join(root, 'apps/desktop/src/features/repository/RepositoryPage.tsx'),
      'utf8',
    );
    const preset = readFileSync(
      join(root, 'packages/design-system/src/tailwind-preset.ts'),
      'utf8',
    );
    const globals = readFileSync(join(root, 'apps/desktop/src/app/globals.css'), 'utf8');

    expect(helper).toContain('animate-menu-flash');
    // Quoted, so the doc comment naming what this is *not* does not trip the check.
    expect(helper).not.toContain("'animate-locate'");
    expect(preset).toContain("'menu-flash'");
    expect(preset).toContain('control-active-a');
    expect(preset).toContain("active: 'hsl(var(--foreground) / var(--control-active-a))'");
    expect(globals).toContain('.reduce-motion .animate-menu-flash');

    const tokens = readFileSync(join(root, 'packages/design-system/src/tokens.css'), 'utf8');
    expect(tokens).toContain('--control-hover-a');
    expect(tokens).toContain('--control-active-a');
    const button = readFileSync(
      join(root, 'packages/design-system/src/components/Button.tsx'),
      'utf8',
    );
    expect(button).toContain('hover:bg-control-hover');
    expect(button).toContain('active:bg-control-active');

    for (const id of ['undo', 'redo', 'terminal', 'refresh'] as const) {
      expect(toolbar).toContain(`data-menu-flash="${id}"`);
    }
    expect(toolbar).toContain('menuFlashId="fetch"');
    expect(toolbar).toContain('menuFlashId="pull"');
    expect(toolbar).toContain('menuFlashId="push"');

    expect(page).toContain("flashMenu('fetch')");
    expect(page).toContain("flashMenu('pull')");
    expect(page).toContain("flashMenu('push')");
    expect(page).toContain("flashMenu('undo')");
    expect(page).toContain("flashMenu('redo')");
    expect(page).toContain("flashMenu('refresh')");
    expect(page).toContain("flashMenu('terminal')");
    // Dialogs fill the screen — no flash
    expect(page).not.toContain("flashMenu('createBranch')");
    expect(page).not.toContain("flashMenu('stash')");
  });
});
