import { cn, InputClearButton } from '@angkorgit/design-system';
import { Command } from 'cmdk';
import type { ReactNode } from 'react';

/**
 * Shared cmdk list chrome.
 * Group headings are full-bleed frosted sticky plates with a bottom border.
 * Top border only on groups after the first (`~`), never on the first heading —
 * so ACTIONS under the search field does not double the input's border-b.
 * Later headings use `top: -1px` so their top border clips when stuck.
 */
export const paletteListClass =
  'max-h-96 overflow-y-auto scroll-pt-7 pb-1.5 pt-0 ' +
  '[&_[cmdk-item]]:mx-1.5 ' +
  '[&_[cmdk-group-heading]]:sticky [&_[cmdk-group-heading]]:top-[-1px] [&_[cmdk-group-heading]]:z-10 ' +
  '[&_[cmdk-group-heading]]:border-t-0 [&_[cmdk-group-heading]]:border-b [&_[cmdk-group-heading]]:border-border-subtle ' +
  '[&_[cmdk-group]~[cmdk-group]>[cmdk-group-heading]]:border-t ' +
  '[&_[cmdk-group-heading]]:bg-surface-overlay/95 [&_[cmdk-group-heading]]:backdrop-blur-sm ' +
  '[&_[cmdk-group-heading]]:px-3.5 [&_[cmdk-group-heading]]:py-1.5 ' +
  '[&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold ' +
  '[&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-faint';

interface PaletteShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  shouldFilter?: boolean;
  onSearchKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  headerIcon?: ReactNode;
  dataAttribute?: string;
  children: ReactNode;
}

/**
 * Shared palette shell for all list-style panels (⌘K, ⌘O, ⌘⇧?).
 * Provides consistent overlay, sizing, input, and list chrome.
 */
export function PaletteShell({
  open,
  onOpenChange,
  label,
  search,
  onSearchChange,
  searchPlaceholder = 'Type to filter…',
  shouldFilter = true,
  onSearchKeyDown,
  headerIcon,
  dataAttribute,
  children,
}: PaletteShellProps) {
  const dataAttrs = dataAttribute && open ? { [dataAttribute]: true } : {};
  const clearSearch = () => onSearchChange?.('');
  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label={label}
      shouldFilter={shouldFilter}
      className="fixed left-1/2 top-24 z-50 w-full max-w-lg -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface-overlay shadow-soft"
      {...dataAttrs}
    >
      {search !== undefined && onSearchChange !== undefined ? (
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          {headerIcon && <div className="shrink-0 text-muted [&>svg]:size-4">{headerIcon}</div>}
          <div className="relative min-w-0 flex-1">
            <Command.Input
              value={search}
              onValueChange={onSearchChange}
              placeholder={searchPlaceholder}
              onKeyDown={onSearchKeyDown}
              className={cn(
                'w-full bg-transparent text-sm text-foreground outline-none placeholder:text-faint',
                search && 'pr-7',
              )}
            />
            {search ? (
              <InputClearButton
                aria-label="Clear search"
                className="absolute right-0 top-1/2 -translate-y-1/2"
                onClick={clearSearch}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="relative border-b border-border-subtle">
          <Command.Input
            value={search ?? ''}
            onValueChange={onSearchChange ?? (() => {})}
            placeholder={searchPlaceholder}
            onKeyDown={onSearchKeyDown}
            className={cn(
              'h-11 w-full bg-transparent px-4 text-sm text-foreground outline-none placeholder:text-faint',
              search && 'pr-10',
            )}
          />
          {search ? (
            <InputClearButton
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2"
              onClick={clearSearch}
            />
          ) : null}
        </div>
      )}
      <Command.List className={paletteListClass}>{children}</Command.List>
    </Command.Dialog>
  );
}

interface PaletteItemProps {
  icon: ReactNode;
  label: string;
  hint?: string;
  quickKey?: number;
  shortcut?: string | ReactNode;
  value?: string;
  keywords?: string[];
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/**
 * Shared palette item with icon, label, and optional kbd badge.
 * Supports Alfred-style quickKey (⌘1-9) or legacy shortcut display.
 */
export function PaletteItem({
  icon,
  label,
  hint,
  quickKey,
  shortcut,
  value,
  keywords,
  active,
  disabled,
  onSelect,
  ...rest
}: PaletteItemProps & { 'data-item-index'?: number }) {
  return (
    <Command.Item
      value={value}
      keywords={keywords}
      disabled={disabled}
      onSelect={onSelect}
      className="flex cursor-default select-none items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-foreground data-[disabled]:cursor-not-allowed data-[disabled]:text-muted data-[disabled]:data-[selected=true]:bg-surface-raised data-[selected=true]:bg-surface-raised [&_svg]:size-4 [&_svg]:text-muted"
      {...rest}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 text-[11px] text-muted/70">{hint}</span>}
      {active && (
        <svg
          className="size-3.5 shrink-0 text-primary"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      )}
      {quickKey !== undefined && (
        <span className="flex shrink-0 items-center gap-0.5 opacity-60">
          <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded border border-border-subtle bg-surface-raised px-1 text-[10px] font-medium text-foreground">
            {typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'}
          </span>
          <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded border border-border-subtle bg-surface-raised px-1 text-[10px] font-medium text-foreground">
            {quickKey}
          </span>
        </span>
      )}
      {!quickKey && shortcut && <span className="shrink-0 text-muted">{shortcut}</span>}
    </Command.Item>
  );
}
