/**
 * Hover / keyboard / press plate for popup menus (context, dropdown, select).
 * Wash is --menu-item-bg-hover. Ink is --menu-item-fg-hover.
 */
/** Radix menus use data-highlighted. cmdk options use data-selected. Same wash. */
export const menuItemHighlightClass = [
  'menu-selection',
  'hover:bg-menu-item hover:text-menu-item-fg',
  'focus:bg-menu-item focus:text-menu-item-fg',
  'data-[highlighted]:bg-menu-item data-[highlighted]:text-menu-item-fg',
  'data-[selected=true]:bg-menu-item data-[selected=true]:text-menu-item-fg',
  'data-[state=open]:bg-menu-item data-[state=open]:text-menu-item-fg',
  'active:bg-menu-item active:text-menu-item-fg',
  'hover:[&_svg]:text-menu-item-fg focus:[&_svg]:text-menu-item-fg data-[highlighted]:[&_svg]:text-menu-item-fg data-[selected=true]:[&_svg]:text-menu-item-fg data-[state=open]:[&_svg]:text-menu-item-fg',
  'hover:[&_span]:text-menu-item-fg focus:[&_span]:text-menu-item-fg data-[highlighted]:[&_span]:text-menu-item-fg data-[selected=true]:[&_span]:text-menu-item-fg data-[state=open]:[&_span]:text-menu-item-fg',
].join(' ');

/** Row rhythm from menu.css. Gap, pad, type, ink, and the highlight wash. */
export const menuItemClass = [
  'relative flex cursor-pointer select-none items-center gap-[var(--menu-item-gap)] rounded-menu-item px-[var(--menu-item-pad-x)] py-[var(--menu-item-pad-y)] text-[length:var(--menu-font)] text-[hsl(var(--menu-item-fg))] outline-none transition-colors',
  // cmdk writes data-disabled="false" on every row. [data-disabled] matches that and drops the click.
  'aria-[disabled=true]:pointer-events-none aria-[disabled=true]:opacity-disabled [&_svg]:size-4 [&_svg]:text-muted',
  menuItemHighlightClass,
].join(' ');

/**
 * Grow from the trigger and retract the same way.
 * Origin is Radix `--radix-popper-transform-origin`. Both state classes sit on
 * the Presence node so close runs before unmount. No `transform` in the keyframes.
 */
export const popupMotionClass = [
  'origin-[var(--radix-popper-transform-origin)]',
  'data-[state=open]:animate-popup-in',
  'data-[state=closed]:animate-popup-out',
].join(' ');

/** Opaque popup plate. Context menus replace this with the glass plate. */
export const menuPlateClass =
  'rounded-menu border-[length:var(--line-width)] border-menu-line bg-menu-plate p-[var(--menu-pad)]';
