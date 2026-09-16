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
  defaultActive = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode;
  islandId: string;
  label: string;
  defaultActive?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      tabIndex={-1}
      data-island
      data-island-id={islandId}
      data-island-default={defaultActive || undefined}
      className={cn(islandPanelClass, className)}
      {...props}
    >
      {children}
    </div>
  );
}
