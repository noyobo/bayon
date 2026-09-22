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

/**
 * Equal-weight option cards inside DialogBody (branch switch, etc.).
 * Pair with `variant="secondary"`.
 */
export const choiceCardClass = 'h-auto justify-start whitespace-normal p-3 text-left';

/**
 * Action roles (use these names in forms):
 * - **primary** (`default`): confirm / Create / Save — one per DialogFooter
 * - **secondary**: raised alternate in body (Browse, Add reviewers, Settings tools)
 * - **tertiary** (`ghost`): Cancel, Preview, toolbar chrome
 * - **destructive** (`danger`): irreversible confirm
 *
 * DialogFooter: Cancel/alternate = tertiary; confirm = primary | destructive.
 * Never secondary for Cancel. Prefer `text-danger` on tertiary for a second
 * destructive path (e.g. “also delete remote”) beside a solid danger confirm.
 */
const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // primary
        default: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
        primary: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
        // secondary (辅)
        secondary:
          'bg-surface-raised text-foreground border border-border hover:bg-surface-overlay',
        // tertiary (次)
        ghost: 'text-muted hover:bg-control-hover hover:text-foreground active:bg-control-active',
        tertiary:
          'text-muted hover:bg-control-hover hover:text-foreground active:bg-control-active',
        // destructive
        danger: 'bg-danger text-danger-foreground hover:bg-danger/90',
        destructive: 'bg-danger text-danger-foreground hover:bg-danger/90',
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

/** Equal-weight option inside DialogBody — icon + title + description. */
export interface ChoiceCardProps extends Omit<ButtonProps, 'children' | 'variant' | 'title'> {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  variant?: ButtonProps['variant'];
}

export const ChoiceCard = React.forwardRef<HTMLButtonElement, ChoiceCardProps>(
  (
    { icon, title, description, variant = 'secondary', className, type = 'button', ...props },
    ref,
  ) => (
    <Button
      ref={ref}
      type={type}
      variant={variant}
      className={cn(choiceCardClass, className)}
      {...props}
    >
      {icon}
      <span>
        <span className="block">{title}</span>
        {description ? (
          <span className="block text-xs font-normal text-muted">{description}</span>
        ) : null}
      </span>
    </Button>
  ),
);
ChoiceCard.displayName = 'ChoiceCard';

/** Ghost icon toggle — `pressed` → primary ink, no background plate. */
export interface ToggleButtonProps extends Omit<ButtonProps, 'variant' | 'aria-pressed'> {
  pressed?: boolean;
}

export const ToggleButton = React.forwardRef<HTMLButtonElement, ToggleButtonProps>(
  ({ pressed = false, className, size = 'icon-sm', type = 'button', ...props }, ref) => (
    <Button
      ref={ref}
      type={type}
      variant="tertiary"
      size={size}
      aria-pressed={pressed}
      className={cn(pressed && iconToggleOnClass, className)}
      {...props}
    />
  ),
);
ToggleButton.displayName = 'ToggleButton';

export { buttonVariants };
