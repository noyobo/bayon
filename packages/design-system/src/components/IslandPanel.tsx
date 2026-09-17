import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/** Floating tool-window plate — WebStorm-style island on the canvas. */
export const islandPanelClass =
  'relative isolate h-full min-h-0 overflow-hidden rounded-island bg-island shadow-island outline-none';

export function IslandPanel({
  children,
  className,
  islandId,
  label,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode;
  islandId: string;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      tabIndex={-1}
      data-focus-region
      data-focus-region-id={islandId}
      className={cn(islandPanelClass, className)}
      {...props}
    >
      {children}
    </div>
  );
}
