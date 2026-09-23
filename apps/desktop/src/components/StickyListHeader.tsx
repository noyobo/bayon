import { cn } from '@bayon/design-system';
import { Fragment, type ReactNode } from 'react';

export type StickyListHeaderLevel = 'pane' | 'group';

/** Same frosted plate as the Graph WIP row — translucent + blur so rows show through. */
export const stickyGlassClass = 'bg-chrome-glass-95 backdrop-blur-sticky';

const LEVEL: Record<StickyListHeaderLevel, string> = {
  pane: 'sticky top-0 z-20 flex h-9 items-center justify-between gap-2 text-xs',
  group: 'sticky top-9 z-10 py-1 text-[11px]',
};

/**
 * Sticky section title inside an `overflow-y` list.
 * `pane` = top chrome (Files, Changes). `group` sits under a pane header (Modified).
 * Wrap each section (header + rows) so sticky releases when that section scrolls away.
 */
export function StickyListHeader({
  level = 'pane',
  tone = 'muted',
  children,
  action,
  className,
}: {
  level?: StickyListHeaderLevel;
  tone?: 'muted' | 'danger';
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        stickyGlassClass,
        'px-2 font-semibold uppercase tracking-wide',
        tone === 'danger' ? 'text-danger' : 'text-muted',
        LEVEL[level],
        className,
      )}
    >
      {action != null ? (
        <Fragment>
          <span className="flex min-w-0 shrink-0 items-center gap-1.5">{children}</span>
          <span className="flex min-w-0 items-center">{action}</span>
        </Fragment>
      ) : (
        children
      )}
    </div>
  );
}

/** Scroll-padding so ↑/↓ selection clears sticky pane (+ optional group) headers. */
export function stickyListScrollPt(hasGroups = false): string {
  return hasGroups ? 'scroll-pt-16' : 'scroll-pt-9';
}
