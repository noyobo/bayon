import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button, type ButtonProps } from './Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './DropdownMenu';
import { Hint } from './Tooltip';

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
}) {
  const action = (
    <Button
      variant={variant}
      size={size}
      className={menu ? 'rounded-r-none' : undefined}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      data-menu-flash={menuFlashId}
    >
      {children}
    </Button>
  );

  return (
    <div className={cn('inline-flex items-center', className)}>
      {hint ? <Hint label={hint}>{action}</Hint> : action}
      {menu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant={variant}
              size="icon-sm"
              className="w-5 rounded-l-none"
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
