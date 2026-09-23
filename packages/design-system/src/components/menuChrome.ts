/**
 * Hover / keyboard plate for popup menus (context, dropdown, select).
 * One step of the primary scale: 50% accent on the theme surface, ink from
 * --primary-foreground-50.
 */
export const menuItemHighlightClass = [
  'focus:bg-primary/50 focus:text-primary-foreground-50',
  'data-[highlighted]:bg-primary/50 data-[highlighted]:text-primary-foreground-50',
  'data-[state=open]:bg-primary/50 data-[state=open]:text-primary-foreground-50',
  'focus:[&_svg]:text-primary-foreground-50 data-[highlighted]:[&_svg]:text-primary-foreground-50 data-[state=open]:[&_svg]:text-primary-foreground-50',
  'focus:[&_span]:text-primary-foreground-50 data-[highlighted]:[&_span]:text-primary-foreground-50 data-[state=open]:[&_span]:text-primary-foreground-50',
].join(' ');
