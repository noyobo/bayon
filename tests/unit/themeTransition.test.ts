import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  runThemeTransition,
  themeAlreadyApplied,
} from '../../apps/desktop/src/app/themeTransition';
import { applyTheme } from '../../packages/design-system/src';

const root = document.documentElement;

function installStart(run: (update: () => void) => void): void {
  const finished = Promise.resolve();
  (
    document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<void> };
    }
  ).startViewTransition = (update) => {
    run(update);
    return { finished };
  };
}

describe('theme transition', () => {
  afterEach(() => {
    root.className = '';
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });

  it('treats the document class as the painted theme', () => {
    applyTheme(root, 'angkor-dawn');
    expect(themeAlreadyApplied(root, 'angkor-dawn')).toBe(true);
    expect(themeAlreadyApplied(root, 'angkor-dusk')).toBe(false);
  });

  it('snaps when reduced motion is on', () => {
    root.classList.add('reduce-motion');
    let started = false;
    installStart(() => {
      started = true;
    });
    let applied = false;
    runThemeTransition(() => {
      applied = true;
    });
    expect(applied).toBe(true);
    expect(started).toBe(false);
    expect(root.classList.contains('switching-theme')).toBe(false);
  });

  it('crossfades with node transitions suppressed, then clears the guard', async () => {
    let sawGuard = false;
    installStart((update) => {
      sawGuard = root.classList.contains('switching-theme');
      update();
    });
    let applied = false;
    runThemeTransition(() => {
      applied = true;
    });
    expect(sawGuard).toBe(true);
    expect(applied).toBe(true);
    expect(root.classList.contains('switching-theme')).toBe(true);
    await Promise.resolve();
    expect(root.classList.contains('switching-theme')).toBe(false);
  });

  it('still applies when a transition is already running', () => {
    installStart(() => {
      throw new Error('active');
    });
    let applied = false;
    runThemeTransition(() => {
      applied = true;
    });
    expect(applied).toBe(true);
    expect(root.classList.contains('switching-theme')).toBe(false);
  });

  it('does not start a second transition while one is running', async () => {
    let starts = 0;
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const ready = Promise.reject(new Error('Old view transition aborted by new view transition'));
    (
      document as Document & {
        startViewTransition?: (update: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      }
    ).startViewTransition = (update) => {
      starts += 1;
      update();
      return { ready, finished };
    };

    runThemeTransition(() => {});
    let second = false;
    runThemeTransition(() => {
      second = true;
    });
    expect(starts).toBe(1);
    expect(second).toBe(true);
    expect(root.classList.contains('switching-theme')).toBe(true);

    finish();
    await finished;
    await Promise.resolve();
    expect(root.classList.contains('switching-theme')).toBe(false);
  });

  it('does not use a theme-* class for the swap guard', () => {
    const css = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/app/globals.css'),
      'utf8',
    );
    expect(css).toContain('html.switching-theme');
    expect(css).toContain('::view-transition-old(root)');
    expect(css).not.toContain('.theme-swap');
  });
});
