import {
  byteChangeTone,
  type FileDiff,
  formatByteChange,
  formatByteChangeTitle,
} from '@bayon/core';
import { cn } from '@bayon/design-system';
import { Fragment } from 'react';
import { DiffStat } from '@/components/DiffStat';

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

/** File identity statistics shared by single-file Diff and File History. */
export function DiffFileMetadata({ diff }: { diff: FileDiff | null }) {
  if (!diff) return null;
  return (
    <Fragment>
      <DiffFileSize oldBytes={diff.oldBytes} newBytes={diff.newBytes} />
      {!diff.isBinary && !diff.isImage && (
        <DiffStat
          additions={diff.additions}
          deletions={diff.deletions}
          className="shrink-0 text-xs"
        />
      )}
    </Fragment>
  );
}
