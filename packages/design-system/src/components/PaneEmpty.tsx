import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { TemplePattern } from './TemplePattern';

/** Centered pane blank: mark, title, one line of why. */
export function PaneEmpty({
  icon,
  title,
  description,
  children,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'relative flex h-full min-h-64 items-center justify-center overflow-hidden bg-background px-6',
        className,
      )}
    >
      <TemplePattern className="[mask-image:radial-gradient(ellipse_at_center,transparent_20%,black_75%)]" />
      <div className="relative flex max-w-[16rem] flex-col items-center gap-3 text-center">
        <span aria-hidden className="rounded-lg bg-primary/15 p-2.5 text-primary [&_svg]:size-5">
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
