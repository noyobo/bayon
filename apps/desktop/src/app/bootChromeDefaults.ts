/**
 * Boot canvas / island hex defaults (design-system angkor-dusk / angkor-dawn
 * swatches). Keep in sync with `window_boot.rs` and `index.html`.
 */

export const BOOT_CANVAS_DARK = '#0e0b08';
export const BOOT_ISLAND_DARK = '#1e1813';
export const BOOT_CANVAS_LIGHT = '#ede8de';
export const BOOT_ISLAND_LIGHT = '#fbfaf6';

function sameHex(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Island plate color that always contrasts with canvas (skeleton 直出). */
export function resolveBootIsland(
  canvas: string | null | undefined,
  island: string | null | undefined,
  scheme: 'dark' | 'light',
): string {
  const bg =
    (canvas && canvas.trim()) || (scheme === 'light' ? BOOT_CANVAS_LIGHT : BOOT_CANVAS_DARK);
  const plate = island && island.trim() ? island.trim() : null;
  if (plate && !sameHex(plate, bg)) return plate;
  return scheme === 'light' ? BOOT_ISLAND_LIGHT : BOOT_ISLAND_DARK;
}
