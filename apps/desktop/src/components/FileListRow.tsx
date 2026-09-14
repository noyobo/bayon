import { cn, Hint } from '@angkorgit/design-system';
import type { HTMLAttributes } from 'react';
import { basename, dirname } from '@/shared/utils';
import { FileTypeIcon } from './FileTypeIcon';
import { StatusBadge } from './StatusBadge';

/** Dense file-list row. 14px marks, locked 28px tall. */
export const FILE_ROW_HEIGHT = 28;
export const FILE_ROW_STRIDE = FILE_ROW_HEIGHT;

export const fileRowAdjacentClass = 'file-list-row';

export const fileRowClass = `${fileRowAdjacentClass} group relative flex h-7 min-h-7 max-h-7 shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-md px-2 text-xs outline-none [overflow-anchor:none]`;

/** Label inside the overlay — Delete / Resolve. */
export const fileRowActionClass =
  'pointer-events-none text-[11px] text-danger group-hover:pointer-events-auto focus-visible:pointer-events-auto';

/** 14px slot. Glyph is a CSS mask so rotate stays inside the box. */
export function FileRowChevron({ open }: { open: boolean }) {
  return <span aria-hidden className={cn('file-row-chevron', open && 'is-open')} />;
}

/** WKWebView focus-scrolls on pointerdown; mousedown is already too late. */
function suppressRowFocusScroll(event: {
  button: number;
  defaultPrevented: boolean;
  target: EventTarget;
  currentTarget: EventTarget;
  preventDefault: () => void;
}) {
  if (event.button !== 0 || event.defaultPrevented) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const control = target.closest('button, input, a, [role="checkbox"]');
  if (control && control !== event.currentTarget) return;
  event.preventDefault();
}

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
  onMouseDown,
  onPointerDown,
  ...rest
}: FileListRowProps) {
  const dir = dirname(path);
  return (
    <Tag
      className={cn(fileRowClass, className)}
      {...(Tag === 'button' ? { type: 'button' as const } : {})}
      {...rest}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        suppressRowFocusScroll(event);
      }}
      onMouseDown={(event) => {
        onMouseDown?.(event);
        suppressRowFocusScroll(event);
      }}
    >
      {leading}
      <StatusBadge kind={kind} />
      <FileTypeIcon path={path} />
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="max-w-full shrink-0 truncate">{basename(path)}</span>
        {extra}
        {showDir && dir ? <span className="min-w-0 flex-1 truncate text-faint">{dir}</span> : null}
      </span>
      {trailing}
      {action ? (
        <span className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center pr-2 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
          <span
            aria-hidden
            className="absolute inset-0 bg-surface group-hover:bg-surface-raised group-data-[selected-file-row]:bg-surface group-data-[selected-file-row]:group-hover:bg-surface"
          />
          <span
            aria-hidden
            className="absolute inset-0 bg-primary/10 opacity-0 group-data-[selected-file-row]:opacity-100"
          />
          <span
            aria-hidden
            className="absolute inset-y-0 right-full w-3 bg-gradient-to-l from-surface to-transparent group-hover:from-surface-raised group-data-[selected-file-row]:from-surface group-data-[selected-file-row]:group-hover:from-surface"
          />
          <span className="relative">
            {actionHint ? <Hint label={actionHint}>{action}</Hint> : action}
          </span>
        </span>
      ) : null}
    </Tag>
  );
}
