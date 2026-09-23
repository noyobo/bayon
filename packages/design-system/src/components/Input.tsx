import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-[var(--field-height)] w-full rounded-field border-field border-field-border bg-field-bg px-[var(--field-pad-x)] py-1 text-[length:var(--field-font)] text-field-fg shadow-raised transition-colors',
      'placeholder:text-field-placeholder focus-visible:outline-none focus-visible:border-field-focus-border focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-field-focus',
      'disabled:cursor-not-allowed disabled:opacity-disabled',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

/**
 * Tiny round clear for search fields. Prefer `SearchInput` for the full chrome;
 * use this alone inside custom shells (Graph find, cmdk palettes).
 * Position with the parent (`absolute right-1.5 top-1/2 -translate-y-1/2`).
 */
export function InputClearButton({
  className,
  'aria-label': ariaLabel = 'Clear',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex size-4 shrink-0 items-center justify-center rounded-pill bg-surface-raised text-muted hover:bg-surface-overlay hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
        className,
      )}
      {...props}
    >
      <X className="size-2.5" strokeWidth={2.5} aria-hidden />
    </button>
  );
}

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[64px] w-full rounded-field border-field border-field-border bg-field-bg px-[var(--field-pad-x)] py-2 text-[length:var(--field-font)] text-field-fg shadow-raised transition-colors',
      'placeholder:text-field-placeholder focus-visible:outline-none focus-visible:border-field-focus-border focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-field-focus',
      'disabled:cursor-not-allowed disabled:opacity-disabled',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
