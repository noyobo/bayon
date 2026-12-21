import { cn, compactDangerActionClass, Hint } from '@bayon/design-system';
import type { CSSProperties, HTMLAttributes } from 'react';
import { FilePathLabel } from './FilePathLabel';
import { FileTypeIcon } from './FileTypeIcon';
import { StatusBadge } from './StatusBadge';

/** Dense file-list row. 14px marks, locked 28px tall. */
export const FILE_ROW_HEIGHT = 28;
export const FILE_ROW_STRIDE = FILE_ROW_HEIGHT;

export const fileRowAdjacentClass = 'file-list-row';

export const fileRowClass = `${fileRowAdjacentClass} group relative flex h-[var(--list-height)] w-full min-w-0 shrink-0 cursor-pointer items-center gap-[var(--list-gap)] overflow-hidden rounded-list px-[var(--list-pad-x)] text-[length:var(--list-font)] outline-none`;

/** Label inside the overlay — Delete / Resolve. Uses compactDangerActionClass hover plate. */
export const fileRowActionClass = cn(
  compactDangerActionClass,
  'pointer-events-none group-hover:pointer-events-auto focus-visible:pointer-events-auto',
);

export function treeIndent(depth: number): string {
  return `calc(var(--list-pad-x) + ${depth} * var(--tree-indent))`;
}

export function treeRowStyle(depth: number): CSSProperties {
  return { paddingLeft: treeIndent(depth), '--tree-depth': depth } as CSSProperties;
}

type FileListRowProps = {
  path: string;
  kind?: string | null;
  treeDepth?: number;
  showDir?: boolean;
  leading?: React.ReactNode;
  extra?: React.ReactNode;
  trailing?: React.ReactNode;
  /** Hover label on the right. Floats over the path; does not take layout width. */
  action?: React.ReactNode;
  actionHint?: React.ReactNode;
  as?: 'div' | 'button';
} & Omit<HTMLAttributes<HTMLElement>, 'className'> & { className?: string };

export function FileListRow({
  path,
  kind,
  treeDepth,
  showDir = treeDepth === undefined,
  leading,
  extra,
  trailing,
  action,
  actionHint,
  as: Tag = 'div',
  className,
  ...rest
}: FileListRowProps) {
  return (
    <Tag
      className={cn(fileRowClass, className)}
      style={treeDepth === undefined ? undefined : treeRowStyle(treeDepth)}
      aria-label={path}
      {...(Tag === 'button' ? { type: 'button' as const, tabIndex: -1 } : {})}
      {...rest}
    >
      {leading}
      <FileTypeIcon path={path} />
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <FilePathLabel path={path} showDir={showDir} className="flex-1 text-xs" />
        {extra}
      </span>
      {trailing}
      <StatusBadge kind={kind} />
      {action ? (
        <span className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center pr-2 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
          <span
            aria-hidden
            className="absolute inset-y-0 -left-12 right-0 bg-gradient-to-l from-surface from-[40%] to-transparent group-hover:from-surface-raised group-data-[selected-file-row]:from-surface group-data-[selected-file-row]:group-hover:from-surface"
          />
          <span
            aria-hidden
            className="absolute inset-y-0 -left-12 right-0 bg-gradient-to-l from-list-selected from-[40%] to-transparent opacity-0 group-data-[selected-file-row]:opacity-100"
          />
          <span className="relative">
            {actionHint ? <Hint label={actionHint}>{action}</Hint> : action}
          </span>
        </span>
      ) : null}
    </Tag>
  );
}
