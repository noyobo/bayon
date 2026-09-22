import { cn } from '@bayon/design-system';

/**
 * Compact `+additions −deletions`. Additions lead, U+2212 for the minus,
 * tabular figures so counts line up. One component so every view — single diff,
 * multi-diff, range, history, hover card — agrees on order and glyph. Type scale
 * and mono/faint styling ride in via `className`.
 */
export function DiffStat({
  additions,
  deletions,
  className,
}: {
  additions: number;
  deletions: number;
  className?: string;
}) {
  return (
    <span className={cn('tabular-nums', className)}>
      <span className="text-success">+{additions}</span>{' '}
      <span className="text-danger">−{deletions}</span>
    </span>
  );
}
