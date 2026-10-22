import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

/**
 * Dialog-type motion. Scale + fade only — do not put `translate()` in the
 * keyframe or it stacks on Tailwind 4's `translate` and the panel jumps.
 * Both classes must sit on the Radix Presence node (Content / Overlay), or
 * close unmounts before the exit animation runs.
 */
export const dialogMotionClass =
  'data-[state=open]:animate-dialog-in data-[state=closed]:animate-dialog-out';

export const dialogScrimClass = cn(
  'fixed inset-0 z-dialog bg-dialog-scrim backdrop-blur-dialog',
  'data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out',
);

/** Header / absolute dismiss — raised plate so the X is findable. */
const dialogCloseClass =
  'shrink-0 rounded-shape bg-surface-raised p-dialog-close text-muted transition-colors hover:bg-control-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring';

type DialogContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  /**
   * `form` (default): inset + gap tokens, Header owns close.
   * `custom`: no pad/gap — caller owns chrome (Settings).
   */
  chrome?: 'form' | 'custom';
  /** Absolute corner close. Prefer the in-header close from `DialogHeader`. */
  showClose?: boolean;
};

/**
 * Shell: Header → Body → Footer.
 * Tokens: `--dialog-inset` / `--dialog-gap` / `--dialog-w-*` / `--dialog-scrim-a` / …
 * Width: `max-w-dialog` (default) or `max-w-dialog-sm|lg|xl|2xl|3xl`.
 */
export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, chrome = 'form', showClose = false, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className={dialogScrimClass} />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed left-1/2 top-1/2 z-dialog flex w-full max-w-dialog -translate-x-1/2 -translate-y-1/2 flex-col',
        'rounded-dialog border border-border bg-surface-overlay shadow-soft',
        dialogMotionClass,
        chrome === 'form' && 'gap-dialog-gap p-dialog-inset',
        chrome === 'custom' && 'gap-0 p-0',
        className,
      )}
      {...props}
    >
      {children}
      {showClose ? (
        <DialogPrimitive.Close
          className={cn(dialogCloseClass, 'absolute right-dialog-inset top-dialog-inset')}
        >
          <X className="size-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      ) : null}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
DialogContent.displayName = 'DialogContent';

/** Focus trap and restore, with no scrim and no motion. The caller owns the plate. */
export const DialogSurface = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Content ref={ref} className={className} {...props} />
  </DialogPrimitive.Portal>
));
DialogSurface.displayName = 'DialogSurface';

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    data-select-scope
    ref={ref}
    className={cn(
      '[overflow-wrap:anywhere] text-base font-semibold leading-none text-foreground',
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = 'DialogTitle';

/** Subtitle under the title row — keep copy short. */
export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    data-select-scope
    ref={ref}
    className={cn('[overflow-wrap:anywhere] text-sm leading-snug text-muted', className)}
    {...props}
  />
));
DialogDescription.displayName = 'DialogDescription';

function isDialogTitleElement(
  child: React.ReactNode,
): child is React.ReactElement<React.ComponentPropsWithoutRef<typeof DialogTitle>> {
  return React.isValidElement(child) && child.type === DialogTitle;
}

/**
 * Title and close on one row; optional subtitle / extras below (`DialogDescription`, …).
 */
export function DialogHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const items = React.Children.toArray(children);
  const title = items.find(isDialogTitleElement);
  const rest = items.filter((child) => !isDialogTitleElement(child));
  return (
    <div className={cn('flex flex-col gap-dialog-gap', className)} {...props}>
      <div className="flex items-center gap-dialog-gap">
        <div className="min-w-0 flex-1">{title}</div>
        <DialogPrimitive.Close className={dialogCloseClass}>
          <X className="size-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </div>
      {rest.length > 0 ? <div className="flex flex-col gap-dialog-gap">{rest}</div> : null}
    </div>
  );
}

/** Main region between header and footer. */
export function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-select-scope
      className={cn('flex min-h-0 flex-col gap-dialog-gap', className)}
      {...props}
    />
  );
}

/** Footer: Cancel/alternate = tertiary (`ghost`); confirm = primary (`default`) or destructive (`danger`). Never secondary Cancel. */
export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-wrap items-center justify-end gap-dialog-gap', className)}
      {...props}
    />
  );
}
