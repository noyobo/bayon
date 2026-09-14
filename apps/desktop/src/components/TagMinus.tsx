import type { LucideProps } from 'lucide-react';
import { forwardRef } from 'react';

/**
 * Lucide-style tag + minus. Pair with `TagPlus` for create/delete tag actions.
 * Prefer over generic `Trash2` when the noun is a tag.
 */
export const TagMinus = forwardRef<SVGSVGElement, LucideProps>(
  (
    {
      color = 'currentColor',
      size = 24,
      strokeWidth = 2,
      absoluteStrokeWidth,
      className,
      ...props
    },
    ref,
  ) => (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={absoluteStrokeWidth ? (Number(strokeWidth) * 24) / Number(size) : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
      {...props}
    >
      <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l1.58-1.58" />
      <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
      <path d="M15 5h6" />
    </svg>
  ),
);
TagMinus.displayName = 'TagMinus';
