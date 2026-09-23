import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button, type ButtonProps } from './Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './DropdownMenu';
import { Hint } from './Tooltip';

/** Other half of a ghost split: same ink as control-hover, a step lighter. */
const peerPlate =
  'group-hover/split:[&:not(:hover)]:bg-[hsl(var(--foreground)/calc(var(--control-hover-a)*0.6))]';

export function SplitButton({
  children,
  hint,
  onClick,
  disabled,
  variant = 'ghost',
  size = 'sm',
  className,
  'aria-label': ariaLabel,
  menu,
  menuLabel,
  menuAlign = 'start',
  menuFlashId,
  hintSide = 'top',
}: {
  children: ReactNode;
  hint?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: ButtonProps['variant'];
  size?: 'sm' | 'icon-sm';
  className?: string;
  'aria-label': string;
  menu?: ReactNode;
  menuLabel?: string;
  menuAlign?: 'start' | 'end' | 'center';
  /** Marks the action for shortcut menu flash (`data-menu-flash`). */
  menuFlashId?: string;
  hintSide?: 'top' | 'bottom' | 'left' | 'right';
}) {
  const ghost = variant === 'ghost' || variant === 'tertiary';
  const action = (
    <Button
      variant={variant}
      size={size}
      className={menu ? cn('rounded-r-none', ghost && peerPlate) : undefined}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      data-menu-flash={menuFlashId}
    >
      {children}
    </Button>
  );

  return (
    <div className={cn('group/split inline-flex items-center', className)}>
      {hint ? (
        <Hint label={hint} side={hintSide}>
          {action}
        </Hint>
      ) : (
        action
      )}
      {menu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant={variant}
              size="icon-sm"
              className={cn('w-5 rounded-l-none', ghost && peerPlate)}
              aria-label={menuLabel ?? 'More options'}
              disabled={disabled}
            >
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={menuAlign}>{menu}</DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
