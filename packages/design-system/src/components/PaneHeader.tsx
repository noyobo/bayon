import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Fixed top chrome for a workspace column (Sidebar, Graph, Inspector, Diff…).
 *
 * Token contract — do not override height or horizontal padding at call sites:
 * - height `h-10` (shared bottom seam across columns)
 * - inset `px-3` (same left/right edge as Graph find / Diff toolbars)
 * - rule `border-b border-border-subtle`
 * - plate `bg-surface`
 *
 * `className` is for extras only (`overflow-hidden`, tighter `gap-1`, …).
 */
export const paneHeaderClass =
  'flex h-10 shrink-0 items-center gap-2 border-b border-border-subtle bg-surface px-3';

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
