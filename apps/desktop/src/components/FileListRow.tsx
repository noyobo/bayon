import { cn } from '@angkorgit/design-system';
import type { HTMLAttributes } from 'react';
import { basename, dirname } from '@/shared/utils';
import { FileTypeIcon } from './FileTypeIcon';
import { StatusBadge } from './StatusBadge';

/** Dense file-list row. 14px marks, locked 24px tall. */
export const FILE_ROW_HEIGHT = 24;
/** 24px row + 2px `.file-list-row + .file-list-row`. Virtualizer slot. */
export const FILE_ROW_STRIDE = 26;

/** Adjacent siblings pick up 2px via `.file-list-row + .file-list-row`. */
export const fileRowAdjacentClass = 'file-list-row [.file-list-row+&]:mt-[2px]';

export const fileRowClass = `${fileRowAdjacentClass} group relative flex h-6 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs`;

/** Label inside the overlay — Delete / Resolve. */
export const fileRowActionClass =
  'pointer-events-none text-[11px] text-danger group-hover:pointer-events-auto focus-visible:pointer-events-auto';

type FileListRowProps = {
  path: string;
  kind?: string | null;
  showDir?: boolean;
  leading?: React.ReactNode;
  extra?: React.ReactNode;
  trailing?: React.ReactNode;
  /** Hover label on the right. Floats over the path; does not take layout width. */
  action?: React.ReactNode;
  as?: 'div' | 'button';
} & Omit<HTMLAttributes<HTMLElement>, 'className'> & { className?: string };

export function FileListRow({
  path,
  kind,
  showDir = true,
  leading,
  extra,
  trailing,
  action,
  as: Tag = 'div',
  className,
  ...rest
}: FileListRowProps) {
  const dir = dirname(path);
  return (
    <Tag
      className={cn(fileRowClass, className)}
      {...(Tag === 'button' ? { type: 'button' as const } : {})}
      {...rest}
    >
      {leading}
      <StatusBadge kind={kind} />
      <FileTypeIcon path={path} />
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span className="max-w-full shrink-0 truncate">{basename(path)}</span>
        {extra}
        {showDir && dir ? <span className="min-w-0 flex-1 truncate text-faint">{dir}</span> : null}
      </span>
      {trailing}
      {action ? (
        <span className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center bg-surface pr-2 opacity-0 transition-opacity before:absolute before:inset-y-0 before:right-full before:w-[12px] before:bg-gradient-to-l before:from-surface before:to-transparent focus-within:opacity-100 group-hover:bg-surface-raised group-hover:opacity-100 group-hover:before:from-surface-raised group-data-[selected-file-row]:bg-surface group-data-[selected-file-row]:before:from-surface">
          {action}
        </span>
      ) : null}
    </Tag>
  );
}
