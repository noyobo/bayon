/**
 * Hover / keyboard / press plate for popup menus (context, dropdown, select).
 * Wash is --menu-item-bg-hover. Ink is --menu-item-fg-hover.
 */
export const menuItemHighlightClass = [
  'hover:bg-menu-item hover:text-menu-item-fg',
  'focus:bg-menu-item focus:text-menu-item-fg',
  'data-[highlighted]:bg-menu-item data-[highlighted]:text-menu-item-fg',
  'data-[state=open]:bg-menu-item data-[state=open]:text-menu-item-fg',
  'active:bg-menu-item active:text-menu-item-fg',
  'focus:[&_svg]:text-menu-item-fg data-[highlighted]:[&_svg]:text-menu-item-fg data-[state=open]:[&_svg]:text-menu-item-fg',
  'focus:[&_span]:text-menu-item-fg data-[highlighted]:[&_span]:text-menu-item-fg data-[state=open]:[&_span]:text-menu-item-fg',
].join(' ');

/** Opaque popup plate. Context menus replace this with the glass plate. */
export const menuPlateClass =
  'rounded-menu border-[length:var(--line-width)] border-menu-line bg-menu-plate p-[var(--menu-pad)]';
