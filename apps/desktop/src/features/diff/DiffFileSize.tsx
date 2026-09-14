import { byteChangeTone, formatByteChange, formatByteChangeTitle } from '@angkorgit/core';
import { cn } from '@angkorgit/design-system';

const TONE_CLASS = {
  muted: 'text-muted',
  danger: 'text-danger',
  success: 'text-success',
  // Temple Gold — closest token to a warning amber.
  warning: 'text-primary',
} as const;

/** Shrink-0 size chip for the Diff / File history path bar. */
export function DiffFileSize({
  oldBytes,
  newBytes,
}: {
  oldBytes: number | null;
  newBytes: number | null;
}) {
  const label = formatByteChange(oldBytes, newBytes);
  if (!label) return null;
  const title = formatByteChangeTitle(oldBytes, newBytes) ?? undefined;
  return (
    <span
      className={cn(
        'shrink-0 tabular-nums text-[10px]',
        TONE_CLASS[byteChangeTone(oldBytes, newBytes)],
      )}
      title={title}
    >
      {label}
    </span>
  );
}
