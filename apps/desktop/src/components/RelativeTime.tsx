import { Hint } from '@angkorgit/design-system';
import { compactTime, formatDate } from '@/shared/utils';

/** Relative buckets (`5 mins`) with the absolute timestamp on hover. */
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
      {/* Inline JetBrains Mono — callers' className must not override the face (#58) */}
      <span style={{ fontFamily: '"JetBrains Mono", monospace' }} className={className}>
        {compactTime(time)}
      </span>
    </Hint>
  );
}
