import type { KeyboardEvent } from 'react';

type ArrowGroupOptions = {
  axis?: 'horizontal' | 'vertical';
  circular?: boolean;
  /** Accepted so call sites stay stable. These strips do not restore a remembered item. */
  memorizeCurrent?: boolean;
};

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * Arrow keys move between controls in this strip.
 * Tab still visits each control in DOM order — do not collapse the strip to one stop.
 * Not Tabster — that library stays off the boot chunk.
 */
export function useArrowFocusGroup(options: ArrowGroupOptions = {}) {
  const horizontal = options.axis !== 'vertical';
  const circular = options.circular !== false;
  return {
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const back = horizontal ? 'ArrowLeft' : 'ArrowUp';
      const forward = horizontal ? 'ArrowRight' : 'ArrowDown';
      if (event.key !== back && event.key !== forward) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (index < 0 || items.length === 0) return;
      const step = event.key === forward ? 1 : -1;
      const dest = index + step;
      if (!circular && (dest < 0 || dest >= items.length)) return;
      event.preventDefault();
      items[(dest + items.length) % items.length]?.focus();
    },
  };
}
