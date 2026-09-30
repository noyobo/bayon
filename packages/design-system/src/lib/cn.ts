import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * `border-field` is a width (`--border-width-field`, 1px). The default merger
 * treats every `border-*` as a color, so `border-field-border` deletes it and
 * the stroke never paints.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'border-w': ['border-field', 'border-button', 'border-switch'],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
