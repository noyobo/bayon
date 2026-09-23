import {
  cn,
  dialogMotionClass,
  dialogScrimClass,
  InputClearButton,
  Kbd,
} from '@bayon/design-system';
import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

/** Alfred position. Motion is `dialogMotionClass` — same as centered dialogs. */
const paletteMotionClass = cn(
  'fixed left-1/2 top-[18%] z-dialog w-full max-w-xl -translate-x-1/2',
  dialogMotionClass,
);

/** Glass plate. Shared by ⌘K, ⌘B, ⌘O, Go to Panel. */
export const paletteDialogClass =
  'overflow-hidden rounded-shape-xl border border-border bg-chrome-glass-95 shadow-soft backdrop-blur-popup';

/**
 * Shared cmdk list chrome.
 * Group labels sit in the scroll, faint and not sticky — they must not paint over rows.
 */
export const paletteListClass =
  'max-h-[min(28rem,52vh)] overflow-y-auto px-1.5 pb-2 pt-1 ' +
  '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-0.5 [&_[cmdk-group-heading]]:pt-2 ' +
  '[&_[cmdk-group]:first-child>[cmdk-group-heading]]:pt-0.5 ' +
  '[&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-normal [&_[cmdk-group-heading]]:text-faint';

/** Selected row plate. Use on cmdk items that are not PaletteItem. */
export const paletteRowClass =
  'flex cursor-default select-none items-center gap-3 rounded-shape-lg px-2 py-1.5 text-sm text-foreground outline-none ' +
  'data-[disabled=true]:cursor-not-allowed data-[disabled=true]:text-muted ' +
  'data-[selected=true]:bg-list-selected ' +
  'data-[selected=true]:[&_.palette-icon]:bg-plate data-[selected=true]:[&_.palette-icon]:text-primary';

export const paletteIconWellClass =
  'palette-icon flex size-8 shrink-0 items-center justify-center rounded-shape bg-surface-raised text-muted [&_svg]:size-3.5';

/** Visible, enabled cmdk rows. Same set ⌘1–9 clicks and numbers. */
export const paletteVisibleItemSelector = '[cmdk-item]:not([hidden]):not([data-disabled="true"])';

export function visiblePaletteItems(scope?: ParentNode | null): HTMLElement[] {
  return Array.from((scope ?? document).querySelectorAll(paletteVisibleItemSelector)).filter(
    (el): el is HTMLElement => el instanceof HTMLElement,
  );
}

const NumberedContext = createContext(false);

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
  /** Alfred: ⌘1–9 / Ctrl+1–9 on the first 9 visible rows. */
  numbered?: boolean;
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
  numbered = false,
  children,
}: PaletteShellProps) {
  const dataAttrs = dataAttribute && open ? { [dataAttribute]: true } : {};
  const clearSearch = () => onSearchChange?.('');
  return (
    <NumberedContext.Provider value={numbered}>
      <Command.Dialog
        open={open}
        onOpenChange={onOpenChange}
        label={label}
        shouldFilter={shouldFilter}
        className={paletteDialogClass}
        overlayClassName={dialogScrimClass}
        contentClassName={paletteMotionClass}
        {...dataAttrs}
      >
        <div className="flex items-center gap-3 px-3.5 pb-3 pt-3.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-shape-lg bg-plate text-primary [&>svg]:size-5">
            {headerIcon ?? <Search />}
          </div>
          <div className="relative min-w-0 flex-1">
            <Command.Input
              value={search ?? ''}
              onValueChange={onSearchChange ?? (() => {})}
              placeholder={searchPlaceholder}
              onKeyDown={onSearchKeyDown}
              className={cn(
                'h-9 w-full rounded-shape bg-transparent pl-3 text-[15px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-faint focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
                search ? 'pr-7' : 'pr-3',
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
        <div className="mx-3.5 h-px bg-border-subtle" />
        <Command.List className={paletteListClass}>{children}</Command.List>
      </Command.Dialog>
    </NumberedContext.Provider>
  );
}

interface PaletteItemProps {
  icon: ReactNode;
  label: string;
  hint?: string;
  shortcut?: string | ReactNode;
  value?: string;
  keywords?: string[];
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

function QuickKeyHint({ n }: { n: number }) {
  const chord = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl';
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <Kbd className="h-5 min-w-5 px-1 text-[10px] text-muted">{chord}</Kbd>
      <Kbd className="h-5 min-w-5 px-1 text-[10px] text-muted">{n}</Kbd>
    </span>
  );
}

/**
 * Shared palette item with icon well, label, and optional kbd.
 * When the shell is `numbered`, the first 9 visible rows show ⌘1–9.
 */
export function PaletteItem({
  icon,
  label,
  hint,
  shortcut,
  value,
  keywords,
  active,
  disabled,
  onSelect,
}: PaletteItemProps) {
  const numbered = useContext(NumberedContext);
  const rowRef = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<number | undefined>();

  useLayoutEffect(() => {
    if (!numbered) {
      setSlot(undefined);
      return;
    }
    const el = rowRef.current;
    if (!el) return;
    const list = el.closest('[cmdk-list]');
    if (!list) return;
    const i = visiblePaletteItems(list).indexOf(el);
    setSlot(i >= 0 && i < 9 ? i + 1 : undefined);
  });

  return (
    <Command.Item
      ref={rowRef}
      value={value ?? label}
      keywords={keywords}
      disabled={disabled}
      onSelect={onSelect}
      className={paletteRowClass}
    >
      <span className={paletteIconWellClass}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <Kbd className="h-5 min-w-0 px-1.5 text-[10px] font-normal text-muted">{hint}</Kbd>}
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
      {slot !== undefined && <QuickKeyHint n={slot} />}
      {slot === undefined && shortcut && <span className="shrink-0 text-muted">{shortcut}</span>}
    </Command.Item>
  );
}
