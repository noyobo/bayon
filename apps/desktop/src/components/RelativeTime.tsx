import { cn, Hint } from '@angkorgit/design-system';
import { compactTime, formatDate } from '@/shared/utils';

/** Relative buckets (`5 mins`) with the absolute timestamp on hover. Inter + tabular-nums (ADR 0010). */
export function RelativeTime({
  time,
  className,
  side,
}: {
  time: number;
  className?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  return (
    <Hint label={formatDate(time)} side={side}>
      <span className={cn('tabular-nums', className)}>{compactTime(time)}</span>
    </Hint>
  );
}
