import { cn } from '@angkorgit/design-system';

const MARK: Record<string, { mark: string; tone: string }> = {
  new: { mark: 'A', tone: 'text-success' },
  untracked: { mark: 'A', tone: 'text-success' },
  modified: { mark: 'M', tone: 'text-primary' },
  deleted: { mark: 'D', tone: 'text-danger' },
  renamed: { mark: 'R', tone: 'text-info' },
  typechange: { mark: 'T', tone: 'text-info' },
  conflicted: { mark: '!', tone: 'text-danger' },
};

/**
 * Bare A / M / D / R / T / ! mark, one per `FileStatusKind`. Fixed 14px box so
 * marks line up down the right edge.
 */
export function StatusBadge({ kind }: { kind: string | null | undefined }) {
  if (!kind) return null;
  const meta = MARK[kind];
  if (!meta) return null;
  return (
    <span
      className={cn(
        'inline-flex size-3.5 shrink-0 items-center justify-center font-mono text-[11px] font-semibold leading-none',
        meta.tone,
      )}
    >
      {meta.mark}
    </span>
  );
}
