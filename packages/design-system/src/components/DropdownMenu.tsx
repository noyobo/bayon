import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronRight } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';
import {
  menuItemClass,
  menuItemHighlightClass,
  menuPlateClass,
  popupMotionClass,
} from './menuChrome';
import { Checkbox } from './misc';

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuGroup = Menu.Group;
export const DropdownMenuSub = Menu.Sub;

/** Dense items: 11px type, 14px marks, tight separators. */
const compactMenuClass =
  '[&_[role=menuitem]]:gap-1.5 [&_[role=menuitem]]:py-1 [&_[role=menuitem]]:text-xs [&_[role=menuitem]>:first-child]:size-3.5 [&_[role=menuitem]_svg]:size-3.5 [&_[role=menuitem]_img]:size-3.5 [&_[role=menuitemcheckbox]]:py-1 [&_[role=menuitemcheckbox]]:text-xs [&_[role=separator]]:my-0.5';

/** Right-click only. Frosted plate; highlight follows the app accent. */
const ContextMenuGlass = React.createContext(false);

const glassMenuClass =
  'rounded-menu border-[color:var(--menu-glass-border)] bg-menu-glass shadow-soft backdrop-blur-popup backdrop-saturate-150';

export const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof Menu.Content>,
  React.ComponentPropsWithoutRef<typeof Menu.Content> & {
    compact?: boolean;
    onOpenAutoFocus?: (event: Event) => void;
  }
>(({ className, compact, sideOffset = 4, ...props }, ref) => {
  const glass = React.useContext(ContextMenuGlass);
  return (
    <Menu.Portal>
      <Menu.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          'z-50 min-w-[10rem] max-h-[min(70vh,32rem)] overflow-y-auto overflow-x-hidden shadow-soft',
          menuPlateClass,
          popupMotionClass,
          compact && compactMenuClass,
          glass && glassMenuClass,
          className,
        )}
        // Anchor is a fixed point that jumps on the next right-click. Optimized
        // tracking ignores that move; poll while a context menu is open.
        updatePositionStrategy={glass ? 'always' : undefined}
        {...props}
      />
    </Menu.Portal>
  );
});
DropdownMenuContent.displayName = 'DropdownMenuContent';

export const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof Menu.Item>,
  React.ComponentPropsWithoutRef<typeof Menu.Item> & { destructive?: boolean }
>(({ className, destructive, ...props }, ref) => (
  <Menu.Item
    ref={ref}
    className={cn(menuItemClass, destructive && 'text-danger [&_svg]:text-danger', className)}
    {...props}
  />
));
DropdownMenuItem.displayName = 'DropdownMenuItem';

export const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof Menu.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof Menu.CheckboxItem> & { indicator?: 'check' | 'checkbox' }
>(({ className, children, indicator = 'check', ...props }, ref) => (
  <Menu.CheckboxItem
    ref={ref}
    className={cn(
      'relative flex cursor-pointer select-none items-center rounded-menu-item py-[var(--menu-item-pad-y)] pl-7 pr-[var(--menu-item-pad-x)] text-[length:var(--menu-font)] text-[hsl(var(--menu-item-fg))] outline-none',
      menuItemHighlightClass,
      className,
    )}
    {...props}
  >
    <span
      className="pointer-events-none absolute left-2 flex items-center justify-center"
      aria-hidden="true"
    >
      {indicator === 'checkbox' ? (
        <Checkbox
          asChild
          checked={props.checked}
          disabled={props.disabled}
          tabIndex={-1}
          role={undefined}
        >
          <span />
        </Checkbox>
      ) : (
        <Menu.ItemIndicator>
          <Check className="size-3.5" />
        </Menu.ItemIndicator>
      )}
    </span>
    {children}
  </Menu.CheckboxItem>
));
DropdownMenuCheckboxItem.displayName = 'DropdownMenuCheckboxItem';

export const DropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof Menu.Label>,
  React.ComponentPropsWithoutRef<typeof Menu.Label>
>(({ className, ...props }, ref) => (
  <Menu.Label
    ref={ref}
    className={cn('px-2 py-1.5 text-xs font-medium text-menu-label', className)}
    {...props}
  />
));
DropdownMenuLabel.displayName = 'DropdownMenuLabel';

export const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof Menu.Separator>,
  React.ComponentPropsWithoutRef<typeof Menu.Separator>
>(({ className, ...props }, ref) => (
  <Menu.Separator
    ref={ref}
    className={cn('-mx-1 my-1 h-[var(--line-width)] bg-menu-separator', className)}
    {...props}
  />
));
DropdownMenuSeparator.displayName = 'DropdownMenuSeparator';

export const DropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof Menu.SubTrigger>,
  React.ComponentPropsWithoutRef<typeof Menu.SubTrigger>
>(({ className, children, ...props }, ref) => (
  <Menu.SubTrigger
    ref={ref}
    className={cn(
      'flex cursor-pointer select-none items-center gap-2 rounded-menu-item px-2 py-1.5 text-sm text-foreground outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-disabled [&_svg]:size-4 [&_svg]:text-muted',
      menuItemHighlightClass,
      className,
    )}
    {...props}
  >
    {children}
    <ChevronRight className="ml-auto size-4" />
  </Menu.SubTrigger>
));
DropdownMenuSubTrigger.displayName = 'DropdownMenuSubTrigger';

export const DropdownMenuSubContent = React.forwardRef<
  React.ElementRef<typeof Menu.SubContent>,
  React.ComponentPropsWithoutRef<typeof Menu.SubContent> & { compact?: boolean }
>(({ className, compact, ...props }, ref) => {
  const glass = React.useContext(ContextMenuGlass);
  return (
    <Menu.Portal>
      <Menu.SubContent
        ref={ref}
        className={cn(
          'z-50 min-w-[10rem] overflow-hidden shadow-soft',
          menuPlateClass,
          popupMotionClass,
          compact && compactMenuClass,
          glass && glassMenuClass,
          className,
        )}
        updatePositionStrategy={glass ? 'always' : undefined}
        {...props}
      />
    </Menu.Portal>
  );
});
DropdownMenuSubContent.displayName = 'DropdownMenuSubContent';

export function DropdownMenuShortcut({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn('ml-auto text-xs tracking-widest text-faint', className)} {...props} />
  );
}

/** Subject row + rule. File / commit / ref headers share this. */
export function DropdownMenuSubject({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.Label>) {
  return (
    <React.Fragment>
      <DropdownMenuLabel
        className={cn('flex min-w-0 max-w-64 items-center gap-1.5 truncate py-1', className)}
        {...props}
      >
        {children}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
    </React.Fragment>
  );
}

/** One context menu at a time. A new shell replaces the previous. */
const openContextMenus = new Set<() => void>();

/** Right-click shell: cursor-anchored, always compact. */
export function ContextMenu({
  x,
  y,
  onClose,
  children,
  onCloseAutoFocus,
}: {
  x: number;
  y: number;
  onClose: () => void;
  children: React.ReactNode;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const [point, setPoint] = React.useState({ x, y });
  const propsPoint = React.useRef(point);
  if (x !== propsPoint.current.x || y !== propsPoint.current.y) {
    const next = { x, y };
    propsPoint.current = next;
    setPoint(next);
  }
  // Secondary button dismiss is synchronous inside pointerdown. Swallow only that call.
  const holdDismiss = React.useRef(false);

  React.useEffect(() => {
    const close = () => onCloseRef.current();
    const previous = [...openContextMenus];
    openContextMenus.add(close);
    for (const other of previous) other();
    return () => {
      openContextMenus.delete(close);
    };
  }, []);

  return (
    <ContextMenuGlass.Provider value={true}>
      <DropdownMenu
        open
        onOpenChange={(next) => {
          if (!next && holdDismiss.current) return;
          if (!next) onClose();
        }}
      >
        <DropdownMenuTrigger asChild>
          <span style={{ position: 'fixed', left: point.x, top: point.y }} />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="bottom"
          compact
          onCloseAutoFocus={onCloseAutoFocus}
          onPointerDownOutside={(event) => {
            const native = event.detail.originalEvent;
            if (native.button !== 2) return;
            // Outside right-click would unmount this menu and replay popup-in.
            event.preventDefault();
            holdDismiss.current = true;
            setPoint({ x: native.clientX, y: native.clientY });
            queueMicrotask(() => {
              holdDismiss.current = false;
            });
          }}
        >
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </ContextMenuGlass.Provider>
  );
}
