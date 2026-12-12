import { cn, Hint } from '@bayon/design-system';
import type { ReactNode } from 'react';
import { COMPACT_TIME_WIDTH_SAMPLES, compactTime, formatDate } from '@/shared/utils';
import { useNow } from './relativeClock';

/** Invisible samples share one grid cell — width = max glyph, height stays one line. */
function CompactTimeSlot({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-grid shrink-0 tabular-nums', className)}>
      {COMPACT_TIME_WIDTH_SAMPLES.map((sample) => (
        <span
          key={sample}
          className="invisible col-start-1 row-start-1 whitespace-nowrap"
          aria-hidden
        >
          {sample}
        </span>
      ))}
      <span className="col-start-1 row-start-1 whitespace-nowrap text-right">{children}</span>
    </span>
  );
}

/** Relative buckets (`5 mins`) with the absolute timestamp on hover. Inter + tabular-nums (ADR 0010). */
export function RelativeTime({
  time,
  className,
  side,
  /** Equal-width column sized to `COMPACT_TIME_WIDTH_SAMPLES` (Graph date). */
  equalWidth = false,
  hintDisabled = false,
}: {
  time: number;
  className?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  equalWidth?: boolean;
  /** Force the absolute-time tip closed (e.g. while dragging). */
  hintDisabled?: boolean;
}) {
  // One shared clock, not a timer per row: the list stays honest while the
  // window sits open, and a bucket change costs one re-render of each label.
  const now = useNow();
  const label = compactTime(time, now / 1000);
  // shrink-0 on the Hint trigger — callers often put it on className, but the
  // flex item is this wrapper; an inner shrink-0 still lets the tip crush and
  // paint over the next sibling (Commit Details hash chip).
  return (
    <Hint label={formatDate(time)} side={side} disabled={hintDisabled} triggerClassName="shrink-0">
      {equalWidth ? (
        <CompactTimeSlot className={className}>{label}</CompactTimeSlot>
      ) : (
        <span className={cn('tabular-nums', className)}>{label}</span>
      )}
    </Hint>
  );
}

/** Header spacer matching `RelativeTime equalWidth` columns. */
export function RelativeTimeColumnLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <CompactTimeSlot className={className}>{children}</CompactTimeSlot>;
}
