import { useEffect, useState } from 'react';

type Box = { top: number; left: number; width: number; height: number };

/** Opt-in: keyboard-focused element gets the global ring. */
export const FOCUS_RING = 'data-focus-ring';

function isRingTarget(el: Element | null): el is HTMLElement {
  return el instanceof HTMLElement && el.hasAttribute(FOCUS_RING) && el.matches(':focus-visible');
}

function panelSeparatorActive(): boolean {
  return !!document.querySelector('[data-separator="active"]');
}

/**
 * One fixed overlay for workspace focus chrome.
 * Mark any focusable with `data-focus-ring`; this tracks its getBoundingClientRect.
 *
 * Layout sync is the target's size (ResizeObserver): window resize and
 * react-resizable-panels both change the flex box. While a separator is
 * dragged the library focuses the handle — keep measuring the prior ring
 * target so the frame stays linked.
 */
export function FocusRingOverlay() {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    let target: HTMLElement | null = null;
    let ro: ResizeObserver | null = null;
    let raf = 0;

    const observe = (el: HTMLElement) => {
      if (target === el) return;
      ro?.disconnect();
      ro = new ResizeObserver(() => schedule());
      ro.observe(el);
      target = el;
    };

    const clear = () => {
      ro?.disconnect();
      ro = null;
      target = null;
      setBox(null);
    };

    const measure = () => {
      raf = 0;
      const active = document.activeElement;
      let el: HTMLElement | null = null;
      if (isRingTarget(active)) {
        el = active;
      } else if (target?.isConnected && panelSeparatorActive()) {
        // Panel drag stole focus onto the separator; keep the prior pane ring.
        el = target;
      }

      if (!el) {
        clear();
        return;
      }

      observe(el);
      const r = el.getBoundingClientRect();
      setBox((prev) =>
        prev &&
        prev.top === r.top &&
        prev.left === r.left &&
        prev.width === r.width &&
        prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height },
      );
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };

    const onBlur = () => schedule();

    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('keydown', schedule);
    document.addEventListener('pointerdown', schedule);
    document.addEventListener('pointerup', schedule);
    // Same signal as panel drag: flex children change size (RO). Window
    // chrome can also shift position without a content-box change.
    window.addEventListener('resize', schedule);
    return () => {
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', onBlur);
      document.removeEventListener('keydown', schedule);
      document.removeEventListener('pointerdown', schedule);
      document.removeEventListener('pointerup', schedule);
      window.removeEventListener('resize', schedule);
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, []);

  if (!box) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[9999] rounded-shape ring-2 ring-inset ring-focus-ring"
      style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
    />
  );
}
