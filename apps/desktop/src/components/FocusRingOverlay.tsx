import { useEffect, useState } from 'react';

type Box = { top: number; left: number; width: number; height: number };

/** Opt-in: keyboard-focused element gets the global ring. */
export const FOCUS_RING = 'data-focus-ring';

/**
 * One fixed overlay for workspace focus chrome.
 * Mark any focusable with `data-focus-ring`; this tracks its getBoundingClientRect.
 */
export function FocusRingOverlay() {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    let observed: Element | null = null;
    let ro: ResizeObserver | null = null;

    const sync = () => {
      const el = document.activeElement;
      if (
        !(el instanceof HTMLElement) ||
        !el.hasAttribute(FOCUS_RING) ||
        !el.matches(':focus-visible')
      ) {
        setBox(null);
        ro?.disconnect();
        ro = null;
        observed = null;
        return;
      }
      const r = el.getBoundingClientRect();
      setBox({ top: r.top, left: r.left, width: r.width, height: r.height });
      if (observed !== el) {
        ro?.disconnect();
        ro = new ResizeObserver(sync);
        ro.observe(el);
        observed = el;
      }
    };

    const onBlur = () => requestAnimationFrame(sync);
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('keydown', sync);
    document.addEventListener('mousedown', sync);
    window.addEventListener('resize', sync);
    return () => {
      document.removeEventListener('focusin', sync);
      document.removeEventListener('focusout', onBlur);
      document.removeEventListener('keydown', sync);
      document.removeEventListener('mousedown', sync);
      window.removeEventListener('resize', sync);
      ro?.disconnect();
    };
  }, []);

  if (!box) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[9999] rounded-md ring-2 ring-inset ring-primary/60"
      style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
    />
  );
}
