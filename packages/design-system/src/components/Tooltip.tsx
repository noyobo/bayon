import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/cn';

const HintsSuspendedContext = React.createContext(false);

const SHOW_DELAY_MS = 400;
const SKIP_DELAY_MS = 300;
const HIDE_GRACE_MS = 40;
const SIDE_OFFSET = 6;
const ARROW_W = 12;
const ARROW_H = 6;
const COLLISION = { top: 40, right: 8, bottom: 24, left: 8 };

/** Above FocusRingOverlay (z-9999) so the keyboard frame never covers a tip. */
const TIP_Z = 'z-[10000]';

/** Tip + arrow as one silhouette: hairline edge + lift (box-shadow would skip the arrow). */
const tipSurfaceClass =
  'bg-surface-overlay [filter:drop-shadow(0_0_1px_hsl(var(--border)))_drop-shadow(0_6px_16px_rgb(0_0_0_/_0.2))]';

type HintSide = 'top' | 'bottom' | 'left' | 'right';
type HintAlign = 'start' | 'center' | 'end';

type HintRequest = {
  anchor: HTMLElement;
  label: React.ReactNode;
  side: HintSide;
  align: HintAlign;
  className?: string;
};

type HintPlacement = {
  top: number;
  left: number;
  side: HintSide;
  arrowOffset: number;
};

type HintController = {
  show: (req: HintRequest) => void;
  hide: (anchor: HTMLElement) => void;
};

const HintControllerContext = React.createContext<HintController | null>(null);

/** App-wide tip mute (drag, etc.). Wired from `useUi.hintsSuspended` in the shell. */
export function TooltipProvider({
  suspendHints = false,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider> & {
  /** Force every `Hint` closed while true. */
  suspendHints?: boolean;
}) {
  return (
    <TooltipPrimitive.Provider {...props}>
      <HintsSuspendedContext.Provider value={suspendHints}>
        <HintControllerRoot>{children}</HintControllerRoot>
      </HintsSuspendedContext.Provider>
    </TooltipPrimitive.Provider>
  );
}

/** True while Graph drag (etc.) mutes tips via `TooltipProvider suspendHints`. */
export function useHintsSuspended(): boolean {
  return React.useContext(HintsSuspendedContext);
}

export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

/**
 * Stock Radix arrow — fill only. Tip chrome uses `filter: drop-shadow` (not
 * box-shadow / border) so the edge wraps tip + arrow as one shape.
 */
export const TooltipArrow = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Arrow>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Arrow>
>(({ className, width = ARROW_W, height = ARROW_H, ...props }, ref) => (
  <TooltipPrimitive.Arrow
    ref={ref}
    width={width}
    height={height}
    className={cn('fill-surface-overlay', className)}
    {...props}
  />
));
TooltipArrow.displayName = 'TooltipArrow';

export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(
  (
    {
      className,
      sideOffset = SIDE_OFFSET,
      // Title bar is 38px; keep a tip from covering the row above (e.g. Open in editor).
      collisionPadding = COLLISION,
      ...props
    },
    ref,
  ) => (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        avoidCollisions
        collisionPadding={collisionPadding}
        className={cn(
          'pointer-events-none max-w-[min(20rem,calc(100vw-16px))] rounded-md px-2.5 py-1.5 text-xs text-foreground animate-fade-in [overflow-wrap:anywhere]',
          TIP_Z,
          tipSurfaceClass,
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  ),
);
TooltipContent.displayName = 'TooltipContent';

/** Same fill triangle as Radix Arrow, for the singleton HintOverlay (no Popper). */
function HintArrow({ side, offset }: { side: HintSide; offset: number }) {
  // Axis-aligned polygons — rotating a down-tip SVG mis-seats left/right bases.
  // Pull 1px into the tip so the fill covers the edge under drop-shadow.
  if (side === 'top') {
    return (
      <svg
        width={ARROW_W}
        height={ARROW_H}
        viewBox={`0 0 ${ARROW_W} ${ARROW_H}`}
        aria-hidden
        className="absolute fill-surface-overlay"
        style={{ left: offset, top: '100%', marginTop: -1 }}
      >
        <polygon points={`0,0 ${ARROW_W},0 ${ARROW_W / 2},${ARROW_H}`} />
      </svg>
    );
  }
  if (side === 'bottom') {
    return (
      <svg
        width={ARROW_W}
        height={ARROW_H}
        viewBox={`0 0 ${ARROW_W} ${ARROW_H}`}
        aria-hidden
        className="absolute fill-surface-overlay"
        style={{ left: offset, bottom: '100%', marginBottom: -1 }}
      >
        <polygon points={`0,${ARROW_H} ${ARROW_W},${ARROW_H} ${ARROW_W / 2},0`} />
      </svg>
    );
  }
  if (side === 'left') {
    // Tip left of anchor → arrow on the tip's right edge, points right.
    return (
      <svg
        width={ARROW_H}
        height={ARROW_W}
        viewBox={`0 0 ${ARROW_H} ${ARROW_W}`}
        aria-hidden
        className="absolute fill-surface-overlay"
        style={{ left: '100%', top: offset, marginLeft: -1 }}
      >
        <polygon points={`0,0 0,${ARROW_W} ${ARROW_H},${ARROW_W / 2}`} />
      </svg>
    );
  }
  // Tip right of anchor → arrow on the tip's left edge, points left.
  return (
    <svg
      width={ARROW_H}
      height={ARROW_W}
      viewBox={`0 0 ${ARROW_H} ${ARROW_W}`}
      aria-hidden
      className="absolute fill-surface-overlay"
      style={{ right: '100%', top: offset, marginRight: -1 }}
    >
      <polygon points={`${ARROW_H},0 ${ARROW_H},${ARROW_W} 0,${ARROW_W / 2}`} />
    </svg>
  );
}
function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function placeHint(
  anchor: DOMRect,
  tipW: number,
  tipH: number,
  preferred: HintSide,
  align: HintAlign,
): HintPlacement {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = SIDE_OFFSET + ARROW_H;

  const alignX = () => {
    if (align === 'start') return anchor.left;
    if (align === 'end') return anchor.right - tipW;
    return anchor.left + anchor.width / 2 - tipW / 2;
  };
  const alignY = () => {
    if (align === 'start') return anchor.top;
    if (align === 'end') return anchor.bottom - tipH;
    return anchor.top + anchor.height / 2 - tipH / 2;
  };

  const candidates: HintSide[] = [preferred];
  for (const s of ['top', 'bottom', 'left', 'right'] as HintSide[]) {
    if (!candidates.includes(s)) candidates.push(s);
  }

  for (const side of candidates) {
    let top = 0;
    let left = 0;
    if (side === 'top') {
      top = anchor.top - tipH - gap;
      left = alignX();
    } else if (side === 'bottom') {
      top = anchor.bottom + gap;
      left = alignX();
    } else if (side === 'left') {
      left = anchor.left - tipW - gap;
      top = alignY();
    } else {
      left = anchor.right + gap;
      top = alignY();
    }

    left = clamp(left, COLLISION.left, vw - tipW - COLLISION.right);
    top = clamp(top, COLLISION.top, vh - tipH - COLLISION.bottom);

    const fits =
      side === 'top'
        ? anchor.top - tipH - gap >= COLLISION.top - 1
        : side === 'bottom'
          ? anchor.bottom + gap + tipH <= vh - COLLISION.bottom + 1
          : side === 'left'
            ? anchor.left - tipW - gap >= COLLISION.left - 1
            : anchor.right + gap + tipW <= vw - COLLISION.right + 1;

    if (fits || side === candidates[candidates.length - 1]) {
      const arrowOffset =
        side === 'top' || side === 'bottom'
          ? clamp(
              anchor.left + anchor.width / 2 - left - ARROW_W / 2,
              8,
              Math.max(8, tipW - ARROW_W - 8),
            )
          : clamp(
              anchor.top + anchor.height / 2 - top - ARROW_W / 2,
              8,
              Math.max(8, tipH - ARROW_W - 8),
            );
      return { top, left, side, arrowOffset };
    }
  }

  return { top: anchor.top, left: anchor.left, side: preferred, arrowOffset: tipW / 2 };
}

const HINT_DISMISS_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Escape',
  'Tab',
  '[',
  ']',
]);

/** Fired by feature code when keyboard moves list selection (arrows often stopPropagation). */
export const HINT_DISMISS_EVENT = 'angkorgit:dismiss-hints';

/** Close the singleton Hint and ignore hover re-open until the pointer actually moves. */
export function dismissHints() {
  window.dispatchEvent(new Event(HINT_DISMISS_EVENT));
}

function HintControllerRoot({ children }: { children: React.ReactNode }) {
  const suspended = useHintsSuspended();
  const [active, setActive] = React.useState<HintRequest | null>(null);
  const activeRef = React.useRef<HintRequest | null>(null);
  const showTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHiddenAt = React.useRef(0);
  // After keyboard dismiss, ignore pointerenter from scroll-under-cursor until a real move.
  const suppressUntilPointerMove = React.useRef(false);
  const suppressOrigin = React.useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const forceHide = React.useCallback(() => {
    // #region agent log
    fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
      body: JSON.stringify({
        sessionId: '608e92',
        runId: 'post-fix',
        hypothesisId: 'B',
        location: 'Tooltip.tsx:forceHide',
        message: 'forceHide',
        data: {
          hadActive: !!activeRef.current,
          hadShowTimer: !!showTimer.current,
          suppress: suppressUntilPointerMove.current,
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    if (showTimer.current) {
      clearTimeout(showTimer.current);
      showTimer.current = null;
    }
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
    setActive(null);
    lastHiddenAt.current = Date.now();
  }, []);

  const dismissFromKeyboard = React.useCallback(() => {
    suppressUntilPointerMove.current = true;
    suppressOrigin.current = null;
    forceHide();
  }, [forceHide]);

  React.useEffect(() => {
    if (!suspended) return;
    forceHide();
  }, [suspended, forceHide]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const matched = HINT_DISMISS_KEYS.has(e.key);
      // #region agent log
      fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
        body: JSON.stringify({
          sessionId: '608e92',
          runId: 'post-fix',
          hypothesisId: matched ? 'B' : 'A',
          location: 'Tooltip.tsx:onKeyDown',
          message: matched ? 'dismiss key' : 'keydown ignored',
          data: {
            key: e.key,
            matched,
            hadActive: !!activeRef.current,
            target: (e.target as HTMLElement | null)?.tagName ?? null,
            capture: true,
          },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
      if (!matched) return;
      dismissFromKeyboard();
    };
    const onDismissEvent = () => {
      // #region agent log
      fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
        body: JSON.stringify({
          sessionId: '608e92',
          runId: 'post-fix',
          hypothesisId: 'F',
          location: 'Tooltip.tsx:HINT_DISMISS_EVENT',
          message: 'dismissHints event',
          data: { hadActive: !!activeRef.current },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
      dismissFromKeyboard();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!suppressUntilPointerMove.current) return;
      if (!suppressOrigin.current) {
        suppressOrigin.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const dx = e.clientX - suppressOrigin.current.x;
      const dy = e.clientY - suppressOrigin.current.y;
      if (dx * dx + dy * dy < 9) return;
      // #region agent log
      fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
        body: JSON.stringify({
          sessionId: '608e92',
          runId: 'post-fix',
          hypothesisId: 'C',
          location: 'Tooltip.tsx:onPointerMove',
          message: 'cleared suppress after real move',
          data: { dx, dy },
          timestamp: Date.now(),
        }),
      }).catch(() => {});
      // #endregion
      suppressUntilPointerMove.current = false;
      suppressOrigin.current = null;
    };
    // #region agent log
    fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
      body: JSON.stringify({
        sessionId: '608e92',
        runId: 'post-fix',
        hypothesisId: 'E',
        location: 'Tooltip.tsx:useEffect',
        message: 'keydown capture + dismissHints listeners mounted',
        data: {},
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener(HINT_DISMISS_EVENT, onDismissEvent);
    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener(HINT_DISMISS_EVENT, onDismissEvent);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [dismissFromKeyboard]);

  const api = React.useMemo<HintController>(
    () => ({
      show(req) {
        // #region agent log
        fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
          body: JSON.stringify({
            sessionId: '608e92',
            hypothesisId: 'B',
            location: 'Tooltip.tsx:show',
            message: 'show called',
            data: {
              suspended,
              suppress: suppressUntilPointerMove.current,
              hadActive: !!activeRef.current,
              label: typeof req.label === 'string' ? req.label.slice(0, 80) : '[node]',
            },
            timestamp: Date.now(),
          }),
        }).catch(() => {});
        // #endregion
        if (suspended || suppressUntilPointerMove.current) return;
        if (hideTimer.current) {
          clearTimeout(hideTimer.current);
          hideTimer.current = null;
        }
        // Already open → retarget instantly (toolbar slide).
        if (activeRef.current) {
          if (showTimer.current) {
            clearTimeout(showTimer.current);
            showTimer.current = null;
          }
          setActive(req);
          return;
        }
        if (showTimer.current) clearTimeout(showTimer.current);
        const delay = Date.now() - lastHiddenAt.current < SKIP_DELAY_MS ? 0 : SHOW_DELAY_MS;
        showTimer.current = setTimeout(() => {
          showTimer.current = null;
          if (suppressUntilPointerMove.current) return;
          // #region agent log
          fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
            body: JSON.stringify({
              sessionId: '608e92',
              hypothesisId: 'B',
              location: 'Tooltip.tsx:showTimer',
              message: 'show timer fired → setActive',
              data: {
                label: typeof req.label === 'string' ? req.label.slice(0, 80) : '[node]',
              },
              timestamp: Date.now(),
            }),
          }).catch(() => {});
          // #endregion
          setActive(req);
        }, delay);
      },
      hide(anchor) {
        if (showTimer.current) {
          clearTimeout(showTimer.current);
          showTimer.current = null;
        }
        // A neighbor may already have claimed the tip.
        if (activeRef.current && activeRef.current.anchor !== anchor) return;
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => {
          hideTimer.current = null;
          setActive(null);
          lastHiddenAt.current = Date.now();
        }, HIDE_GRACE_MS);
      },
    }),
    [suspended],
  );

  // #region agent log
  React.useEffect(() => {
    fetch('http://127.0.0.1:7605/ingest/2eba304d-0330-4e9b-8d9b-1d3551456671', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '608e92' },
      body: JSON.stringify({
        sessionId: '608e92',
        hypothesisId: 'D',
        location: 'Tooltip.tsx:activeEffect',
        message: 'active changed',
        data: {
          active: !!active,
          label:
            active && typeof active.label === 'string'
              ? active.label.slice(0, 80)
              : active
                ? '[node]'
                : null,
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  }, [active]);
  // #endregion

  return (
    <HintControllerContext.Provider value={api}>
      {children}
      <HintOverlay active={active} />
    </HintControllerContext.Provider>
  );
}

function HintOverlay({ active }: { active: HintRequest | null }) {
  const tipRef = React.useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = React.useState<HintPlacement | null>(null);
  const [shown, setShown] = React.useState(false);
  const [slide, setSlide] = React.useState(false);
  const openRef = React.useRef(false);

  React.useLayoutEffect(() => {
    if (!active) {
      setShown(false);
      setSlide(false);
      openRef.current = false;
      setPlacement(null);
      return;
    }
    const tip = tipRef.current;
    if (!tip) return;

    const measure = () => {
      if (!active.anchor.isConnected) return;
      const anchor = active.anchor.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      const next = placeHint(
        anchor,
        tipRect.width || tip.offsetWidth,
        tipRect.height || tip.offsetHeight,
        active.side,
        active.align,
      );
      setPlacement(next);
      setShown(true);
      // Retarget while already open → slide; first open snaps.
      setSlide(openRef.current);
      openRef.current = true;
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(tip);
    ro.observe(active.anchor);
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [active]);

  if (!active && !placement) return null;

  const side = placement?.side ?? active?.side ?? 'top';

  const node = (
    <div
      ref={tipRef}
      role="tooltip"
      aria-hidden={!active}
      className={cn(
        'pointer-events-none fixed max-w-[min(20rem,calc(100vw-16px))] rounded-md px-2.5 py-1.5 text-xs text-foreground [overflow-wrap:anywhere]',
        TIP_Z,
        tipSurfaceClass,
        shown && active ? 'opacity-100' : 'opacity-0',
        slide
          ? 'transition-[top,left,opacity] duration-150 ease-out'
          : 'transition-opacity duration-100',
        active?.className,
      )}
      style={{
        top: placement?.top ?? -9999,
        left: placement?.left ?? -9999,
        visibility: placement ? 'visible' : 'hidden',
      }}
    >
      {active?.label}
      {placement && <HintArrow side={side} offset={placement.arrowOffset} />}
    </div>
  );

  return createPortal(node, document.body);
}

export function Hint({
  label,
  children,
  side = 'top',
  align = 'center',
  className,
  triggerClassName,
  disabled = false,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  side?: HintSide;
  /** Anchor along the preferred side. Use `start` for wide path / truncated-label triggers. */
  align?: HintAlign;
  className?: string;
  /** Layout on the hover target (e.g. `min-w-0 flex-1` for truncated path rows). */
  triggerClassName?: string;
  /** Force this tip closed (per-control). Prefer `TooltipProvider suspendHints` for app-wide mute. */
  disabled?: boolean;
}) {
  const suspended = useHintsSuspended();
  const api = React.useContext(HintControllerContext);
  const triggerRef = React.useRef<HTMLSpanElement>(null);

  // Span wrapper: disabled buttons use pointer-events-none, so the span stays hittable.
  return (
    <span
      ref={triggerRef}
      className={cn('inline-flex max-w-full', triggerClassName)}
      onPointerEnter={() => {
        if (disabled || suspended || !api || !triggerRef.current) return;
        api.show({
          anchor: triggerRef.current,
          label,
          side,
          align,
          className,
        });
      }}
      onPointerLeave={() => {
        if (!api || !triggerRef.current) return;
        api.hide(triggerRef.current);
      }}
    >
      {children}
    </span>
  );
}
