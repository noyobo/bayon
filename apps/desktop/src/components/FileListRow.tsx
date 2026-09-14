import { cn, Hint } from '@angkorgit/design-system';
import type { HTMLAttributes } from 'react';
import { basename, dirname } from '@/shared/utils';
import { FileTypeIcon } from './FileTypeIcon';
import { StatusBadge } from './StatusBadge';

/** Dense file-list row. 14px marks, locked 28px tall. */
export const FILE_ROW_HEIGHT = 28;
export const FILE_ROW_STRIDE = FILE_ROW_HEIGHT;

export const fileRowAdjacentClass = 'file-list-row';

export const fileRowClass = `${fileRowAdjacentClass} group relative flex h-7 shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-md px-2 text-xs outline-none`;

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
  actionHint?: string;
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
  actionHint,
  as: Tag = 'div',
  className,
  ...rest
}: FileListRowProps) {
  const dir = dirname(path);
  return (
    <Tag
      className={cn(fileRowClass, className)}
      {...(Tag === 'button' ? { type: 'button' as const, tabIndex: -1 } : {})}
      {...rest}
    >
      {leading}
      <StatusBadge kind={kind} />
      <FileTypeIcon path={path} />
      <span className="flex min-w-0 flex-1 items-center gap-1.5 font-mono">
        <span className="max-w-full shrink-0 truncate">{basename(path)}</span>
        {extra}
        {showDir && dir ? <span className="min-w-0 flex-1 truncate text-faint">{dir}</span> : null}
      </span>
      {trailing}
      {action ? (
        <span className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center pr-2 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
          <span
            aria-hidden
            className="absolute inset-y-0 -left-12 right-0 bg-gradient-to-l from-surface from-[40%] to-transparent group-hover:from-surface-raised group-data-[selected-file-row]:from-surface group-data-[selected-file-row]:group-hover:from-surface"
          />
          <span
            aria-hidden
            className="absolute inset-y-0 -left-12 right-0 bg-gradient-to-l from-primary/10 from-[40%] to-transparent opacity-0 group-data-[selected-file-row]:opacity-100"
          />
          <span className="relative">
            {actionHint ? <Hint label={actionHint}>{action}</Hint> : action}
          </span>
        </span>
      ) : null}
    </Tag>
  );
}
