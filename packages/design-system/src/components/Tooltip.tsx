import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import * as React from 'react';
import { cn } from '../lib/cn';

const HintsSuspendedContext = React.createContext(false);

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
        {children}
      </HintsSuspendedContext.Provider>
    </TooltipPrimitive.Provider>
  );
}

export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(
  (
    {
      className,
      sideOffset = 6,
      // Title bar is 38px; keep a Hint from covering the row above (e.g. Open in editor).
      collisionPadding = { top: 40, right: 8, bottom: 24, left: 8 },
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
          'pointer-events-none z-50 max-w-[min(20rem,calc(100vw-16px))] rounded-md border border-border bg-surface-overlay px-2.5 py-1.5 text-xs text-foreground shadow-soft animate-fade-in [overflow-wrap:anywhere]',
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  ),
);
TooltipContent.displayName = 'TooltipContent';

export function Hint({
  label,
  children,
  side,
  className,
  triggerClassName,
  disabled = false,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
  /** Layout on the hover target (e.g. `min-w-0 flex-1` for truncated path rows). */
  triggerClassName?: string;
  /** Force this tip closed (per-control). Prefer `TooltipProvider suspendHints` for app-wide mute. */
  disabled?: boolean;
}) {
  const suspended = React.useContext(HintsSuspendedContext);
  // disableHoverableContent: Radix's grace area keeps the previous tip open when
  // the pointer moves sideways onto an adjacent trigger (toolbar icons). Content
  // is already pointer-events-none, so hoverable content adds no value.
  //
  // Span wrapper: disabled buttons use pointer-events-none, so asChild on the
  // button itself never receives hover. The span stays hittable (Radix pattern).
  return (
    <Tooltip
      open={disabled || suspended ? false : undefined}
      delayDuration={400}
      disableHoverableContent
    >
      <TooltipTrigger asChild>
        <span className={cn('inline-flex max-w-full', triggerClassName)}>{children}</span>
      </TooltipTrigger>
      <TooltipContent side={side} className={className}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
