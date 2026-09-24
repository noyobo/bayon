import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Content-sized top chrome for a workspace column (Graph, Inspector, Diff…).
 *
 * Token contract — do not override height or padding at call sites:
 * - content determines height
 * - inset `p-header` (`--header-inset`)
 * - subtle bottom rule separates controls from pane content
 * - fill is the frosted glass plate, a step off the island
 *
 * `className` is for extras only (`overflow-hidden`, tighter `gap-1`, …).
 */
export const paneHeaderClass =
  'flex shrink-0 items-center gap-2 border-b border-border-subtle bg-chrome-glass-95 p-header';

export function PaneHeader({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }) {
  return (
    <div className={cn(paneHeaderClass, className)} {...props}>
      {children}
    </div>
  );
}
