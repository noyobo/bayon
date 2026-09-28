import { type Theme, themeBase } from '@bayon/design-system';

/**
 * One document crossfade for a theme change.
 * Token triplets are not interpolable colors, and `transition-colors` only
 * eases the nodes that opted in — the rest of the window cuts ahead of them.
 * Snapshot the document instead, and suppress those node transitions for
 * the duration. `.reduce-motion` and a missing View Transition API snap.
 */

type ThemeViewTransition = { finished: Promise<void> };

let active = 0;

export function themeAlreadyApplied(root: HTMLElement, theme: Theme): boolean {
  const base = themeBase(theme);
  if (!root.classList.contains(base)) return false;
  if (root.classList.contains(base === 'dark' ? 'light' : 'dark')) return false;
  const named = [...root.classList].find((name) => name.startsWith('theme-'));
  if (theme === 'dark' || theme === 'light') return named === undefined;
  return named === `theme-${theme}`;
}

function motionReduced(): boolean {
  if (document.documentElement.classList.contains('reduce-motion')) return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clearSwap(): void {
  active -= 1;
  if (active <= 0) {
    active = 0;
    document.documentElement.classList.remove('switching-theme');
  }
}

/** Run `apply` now, or inside a document view transition when motion is allowed. */
export function runThemeTransition(apply: () => void): void {
  const start = (
    document as Document & {
      startViewTransition?: (update: () => void) => ThemeViewTransition;
    }
  ).startViewTransition;
  if (!start || motionReduced()) {
    apply();
    return;
  }

  const root = document.documentElement;
  root.classList.add('switching-theme');
  let transition: ThemeViewTransition;
  try {
    transition = start.call(document, apply);
  } catch {
    apply();
    if (active === 0) root.classList.remove('switching-theme');
    return;
  }
  active += 1;
  void transition.finished.then(clearSwap, clearSwap);
}
