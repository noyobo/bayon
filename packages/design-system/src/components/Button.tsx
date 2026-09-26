import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../lib/cn';

/**
 * Ghost icon toolbar selected/on — primary ink only (no fill plate).
 * Prefer `ToggleButton` over applying this by hand.
 */
export const iconToggleOnClass =
  'bg-button-toggle-checked text-button-toggle hover:text-button-toggle';

/**
 * Compact inline text action (hunk header, dense chrome).
 * Always a hover plate — never ink-only.
 */
export const compactActionClass =
  'inline-flex shrink-0 items-center rounded-shape-sm px-1 transition-colors hover:bg-button-compact hover:text-button-compact-fg active:bg-button-compact';

/**
 * Destructive compact text action (file-row Delete / Resolve overlay).
 * Always a hover plate — never ink-only.
 */
export const compactDangerActionClass =
  'rounded-shape-sm px-1 text-[11px] text-danger transition-colors hover:bg-button-compact-danger active:bg-button-compact-danger';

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
  'inline-flex select-none items-center justify-center gap-[var(--button-gap)] whitespace-nowrap rounded-button text-[length:var(--button-font)] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-(--control-focus-ring) disabled:pointer-events-none disabled:opacity-disabled [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // primary
        default:
          '[--control-focus-ring:var(--ring)] border-0 bg-button-primary text-button-primary-fg shadow-raised hover:bg-button-primary-hover active:bg-button-primary-hover disabled:bg-button-primary',
        primary:
          '[--control-focus-ring:var(--ring)] border-0 bg-button-primary text-button-primary-fg shadow-raised hover:bg-button-primary-hover active:bg-button-primary-hover disabled:bg-button-primary',
        // secondary (辅)
        secondary:
          'border-button border-button-secondary-border bg-button-secondary text-button-secondary-fg hover:border-[hsl(var(--button-secondary-border-hover))] hover:bg-button-secondary-hover active:bg-button-secondary-hover disabled:bg-button-secondary focus-visible:ring-inset',
        // tertiary (次). Inset: these sit flush in toolbars and islands.
        ghost:
          'border-0 text-button-ghost hover:bg-button-ghost-hover hover:text-button-ghost-fg-hover active:bg-button-ghost-active disabled:bg-transparent focus-visible:ring-inset',
        tertiary:
          'border-0 text-button-ghost hover:bg-button-ghost-hover hover:text-button-ghost-fg-hover active:bg-button-ghost-active disabled:bg-transparent focus-visible:ring-inset',
        // destructive
        danger:
          '[--control-focus-ring:var(--ring)] border-0 bg-button-danger text-button-danger-fg hover:bg-button-danger-hover active:bg-button-danger-hover disabled:bg-button-danger',
        destructive:
          '[--control-focus-ring:var(--ring)] border-0 bg-button-danger text-button-danger-fg hover:bg-button-danger-hover active:bg-button-danger-hover disabled:bg-button-danger',
      },
      size: {
        default: 'h-[var(--button-height)] px-[var(--button-pad-x)]',
        sm: 'h-[var(--button-height-sm)] px-[var(--button-pad-x-sm)] text-[length:var(--button-font-sm)]',
        lg: 'h-[var(--button-height-lg)] rounded-[var(--button-radius-lg)] px-[var(--button-pad-x-lg)]',
        icon: 'h-[var(--button-height)] w-[var(--button-height)]',
        'icon-sm': 'h-[var(--button-height-sm)] w-[var(--button-height-sm)]',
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
