import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Centered pane blank: mark, title, one line of why.
 * `column` centers on the column island, not the box under its header, so every
 * column shares one line. It takes no clicks and paints no plate — the header
 * stays usable. The window texture lives on `body`, not here.
 */
export function PaneEmpty({
  icon,
  title,
  description,
  children,
  className,
  column = false,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
  /** Center on the column, ignoring that column's header. */
  column?: boolean;
}) {
  return (
    <div
      className={cn(
        column
          ? 'pointer-events-none absolute inset-0 z-0 flex items-center justify-center px-6'
          : 'relative flex h-full min-h-64 items-center justify-center overflow-hidden px-6',
        className,
      )}
    >
      <div
        className={cn(
          'relative flex max-w-[16rem] flex-col items-center gap-3 text-center',
          // One height for every column, so a longer caption does not lift the icon.
          column && 'pointer-events-auto min-h-40',
        )}
      >
        <span aria-hidden className="rounded-shape-lg bg-plate p-2.5 text-primary [&_svg]:size-5">
          {icon}
        </span>
        <div>
          <p className="text-sm font-medium text-foreground">{title}</p>
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
        {children}
      </div>
    </div>
  );
}
