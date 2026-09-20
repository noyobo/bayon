import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../lib/cn';

/**
 * Ghost icon toolbar selected/on — primary ink only (no fill plate).
 * Prefer `ToggleButton` over applying this by hand.
 */
export const iconToggleOnClass = 'text-primary hover:text-primary';

/**
 * Compact inline text action (hunk header, dense chrome).
 * Always a hover plate — never ink-only.
 */
export const compactActionClass =
  'inline-flex shrink-0 items-center rounded px-1 transition-colors hover:bg-surface-raised hover:text-foreground';

/**
 * Destructive compact text action (file-row Delete / Resolve overlay).
 * Always a hover plate — never ink-only.
 */
export const compactDangerActionClass =
  'rounded px-1 text-[11px] text-danger transition-colors hover:bg-danger/15';

const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
        secondary:
          'bg-surface-raised text-foreground border border-border hover:bg-surface-overlay',
        ghost: 'text-muted hover:bg-control-hover hover:text-foreground active:bg-control-active',
        danger: 'bg-danger text-danger-foreground hover:bg-danger/90',
        outline: 'border border-border bg-transparent hover:bg-surface-raised',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-8 px-3',
        sm: 'h-7 rounded-md px-2 text-xs',
        lg: 'h-10 rounded-lg px-4',
        icon: 'h-8 w-8',
        'icon-sm': 'h-7 w-7',
        'icon-xs': 'h-6 w-6',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

/** Ghost icon toggle — `pressed` → primary ink, no background plate. */
export interface ToggleButtonProps extends Omit<ButtonProps, 'variant' | 'aria-pressed'> {
  pressed?: boolean;
}

export const ToggleButton = React.forwardRef<HTMLButtonElement, ToggleButtonProps>(
  ({ pressed = false, className, size = 'icon-sm', type = 'button', ...props }, ref) => (
    <Button
      ref={ref}
      type={type}
      variant="ghost"
      size={size}
      aria-pressed={pressed}
      className={cn(pressed && iconToggleOnClass, className)}
      {...props}
    />
  ),
);
ToggleButton.displayName = 'ToggleButton';

export { buttonVariants };
