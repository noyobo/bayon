import { cn } from '@bayon/design-system';
import { fileStatusMeta } from './fileStatus';

/**
 * Bare A / M / D / R / T / ! mark, one per `FileStatusKind`. Fixed 14px box so
 * marks line up down the right edge. Color comes from the shared status source.
 */
export function StatusBadge({ kind }: { kind: string | null | undefined }) {
  const meta = fileStatusMeta(kind);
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
