import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { Loader2, Square, SquareCheck, SquareMinus } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';

export function Badge({
  className,
  tone = 'neutral',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: 'neutral' | 'primary' | 'success' | 'danger' | 'info';
}) {
  const tones = {
    neutral: 'bg-surface-raised text-muted border-border',
    primary: 'bg-plate text-primary border-accent-30',
    success: 'bg-success-wash text-success border-success-30',
    danger: 'bg-danger-wash text-danger border-danger-30',
    info: 'bg-info-wash text-info border-info-30',
  } as const;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-medium leading-4',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Separator({
  className,
  orientation = 'horizontal',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { orientation?: 'horizontal' | 'vertical' }) {
  return (
    <div
      role="separator"
      className={cn(
        'shrink-0 bg-line-subtle',
        orientation === 'horizontal'
          ? 'h-[var(--line-width)] w-full'
          : 'h-full w-[var(--line-width)]',
        className,
      )}
      {...props}
    />
  );
}

export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-shape-sm border border-border bg-surface-raised px-1 pb-px font-sans text-[11px] font-medium tracking-tight text-foreground',
        // Keycap: a lit top face over a solid bottom wall. Both sides read off themed
        // tokens, so every theme gets its own depth without a new shadow variable.
        'shadow-[inset_0_1px_0_hsl(var(--surface-overlay)),0_2px_0_hsl(var(--border))]',
        className,
      )}
      {...props}
    />
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-4 animate-spin text-muted', className)} />;
}

export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> & { size?: 'sm' | 'md' }
>(({ className, size = 'md', ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      'peer inline-flex shrink-0 cursor-pointer items-center rounded-switch border-switch border-[color:var(--switch-border)] transition-colors',
      'focus-visible:outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-disabled',
      'data-[state=unchecked]:bg-switch-off data-[state=checked]:bg-switch-on',
      size === 'sm' ? 'h-4 w-7' : 'h-5 w-9',
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        'pointer-events-none block rounded-switch bg-switch-thumb shadow-raised transition-transform data-[state=unchecked]:translate-x-0 data-[state=checked]:bg-switch-thumb-on',
        size === 'sm'
          ? 'size-3 data-[state=checked]:translate-x-3'
          : 'size-4 data-[state=checked]:translate-x-4',
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = 'Switch';

export const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      'group peer inline-flex size-4 shrink-0 items-center justify-center rounded-[var(--checkbox-radius)] text-[hsl(var(--checkbox-fg))] transition-colors',
      'hover:text-[hsl(var(--checkbox-fg-hover))] focus-visible:outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-disabled',
      'data-[state=checked]:text-checkbox-checked data-[state=indeterminate]:text-checkbox-checked',
      className,
    )}
    {...props}
  >
    <Square className="size-full group-data-[state=checked]:hidden group-data-[state=indeterminate]:hidden" />
    <SquareMinus className="hidden size-full group-data-[state=indeterminate]:block" />
    <SquareCheck className="hidden size-full group-data-[state=checked]:block" />
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = 'Checkbox';
