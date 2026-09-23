/**
 * Token hover wash that fills the host box, including corners.
 * Host must already be positioned (`relative` / `absolute` / `sticky`) so
 * `before:absolute` covers this element — do not add `relative` here; it
 * would win over `absolute`/`sticky` via tailwind-merge and un-stick rows.
 */
export function overlayTint(on: boolean): string {
  return on
    ? "before:pointer-events-none before:absolute before:inset-0 before:border-l-2 before:border-primary before:bg-list-selected before:content-['']"
    : '';
}
