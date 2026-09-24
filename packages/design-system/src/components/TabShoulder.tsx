import { cn } from '../lib/cn';

/** Quarter-circle notch. Size follows `--island-radius`, so a square chrome draws nothing. */
const SHOULDER_PATH = 'M10 0V10H0C5.523 10 10 5.523 10 0Z';

/**
 * Concave corner that flares a connected tab into the island below it.
 *
 * `side` is where the shoulder sits relative to the tab, so a tab flush against
 * the island edge draws only its inner one.
 */
export function TabShoulder({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 10 10"
      className={cn(
        'pointer-events-none absolute bottom-0 size-[var(--island-radius)] fill-island',
        side === 'left' ? '-left-[var(--island-radius)]' : '-right-[var(--island-radius)]',
      )}
    >
      <path
        d={SHOULDER_PATH}
        transform={side === 'right' ? 'translate(10 0) scale(-1 1)' : undefined}
      />
    </svg>
  );
}
