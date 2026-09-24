import { cn } from '@bayon/design-system';
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  forwardRef,
  type MutableRefObject,
  type Ref,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';

/**
 * Scroll-axis breathing room for a scroll container, so row highlights and
 * focus rings never sit flush against the top/bottom edge.
 *
 * Bottom always breathes. The top only needs room when nothing already fills
 * that edge — pass `topFlush` when a header occupies it (a `sticky top-0`
 * StickyListHeader, or an external column-header bar sitting right above).
 *
 * ponytail: relies on WebKit rendering a scroll container's padding-bottom at
 * the scroll extreme (modern WKWebView / WebView2 / WebKitGTK do). If an older
 * engine ever drops it, switch the bottom room to the virtualizer paddingEnd.
 */
export function scrollInsetClass(topFlush = false): string {
  return topFlush ? 'pb-2 scroll-pb-2' : 'pt-2 pb-2 scroll-pt-2 scroll-pb-2';
}

/** Fade depth at each scroll edge. Deeper than --list-radius (6px) so no hard corner shows. */
const FADE = '12px';

function assignRef(ref: Ref<HTMLDivElement> | undefined, node: HTMLDivElement | null) {
  if (typeof ref === 'function') ref(node);
  else if (ref) (ref as MutableRefObject<HTMLDivElement | null>).current = node;
}

/**
 * A vertical scroll container that owns the scroll-edge inset (above) and,
 * when `fade` is on, a top/bottom mask so a highlighted row dissolves into the
 * panel instead of being hard-clipped by the rounded scroll box. The mask on an
 * edge vanishes once you reach it (nothing more to scroll there), so the first
 * and last rows stay crisp at rest.
 *
 * Horizontal / content padding stays with the caller — pass it via `className`.
 * The ref forwards to the scroll element, so virtualizers keep using it as
 * their `getScrollElement()`.
 */
export const ScrollView = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<'div'> & { topFlush?: boolean; fade?: boolean }
>(function ScrollView({ topFlush, fade = true, className, style, children, ...rest }, ref) {
  const innerRef = useRef<HTMLDivElement>(null);
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      assignRef(ref, node);
    },
    [ref],
  );

  // Edge mask driven by scroll position — written straight to the DOM (no
  // setState) so a virtualized list is not re-rendered on every scroll frame.
  const paint = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;
    if (!fade) {
      el.style.maskImage = '';
      el.style.webkitMaskImage = '';
      return;
    }
    const atTop = el.scrollTop <= 0;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    const mask =
      `linear-gradient(to bottom,` +
      ` rgba(0,0,0,${atTop ? 1 : 0}) 0,` +
      ` #000 var(--scroll-fade),` +
      ` #000 calc(100% - var(--scroll-fade)),` +
      ` rgba(0,0,0,${atBottom ? 1 : 0}) 100%)`;
    el.style.maskImage = mask;
    el.style.webkitMaskImage = mask;
  }, [fade]);

  // Re-measure after every commit (content / prop changes) — a cheap read+write.
  useLayoutEffect(paint);

  // Recompute on scroll and on size changes (pane resize, content growth).
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    el.addEventListener('scroll', paint, { passive: true });
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', paint);
      ro.disconnect();
    };
  }, [paint]);

  return (
    <div
      ref={setRef}
      className={cn('overflow-y-auto', scrollInsetClass(topFlush), className)}
      style={{ ['--scroll-fade' as keyof CSSProperties]: FADE, ...style }}
      {...rest}
    >
      {children}
    </div>
  );
});
