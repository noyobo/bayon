import { useId } from 'react';
import { cn } from '../lib/cn';

const CLIP =
  'm16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551';

export type IconName = 'stage-file' | 'unstage-file' | 'stage-all';

/** Clip-corner glyph for Stage / Unstage / Stage all. */
export function stageIconName({ staged, all }: { staged?: boolean; all?: boolean }): IconName {
  if (all) return 'stage-all';
  return staged ? 'unstage-file' : 'stage-file';
}

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const cutId = `icon-cut-${useId().replaceAll(':', '')}`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn('size-4 shrink-0', className)}
    >
      <defs>
        <mask id={cutId} maskUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="white" />
          <circle cx="18.5" cy="18.5" r="5.2" fill="black" />
        </mask>
      </defs>
      <g mask={`url(#${cutId})`}>
        <path d={CLIP} />
      </g>
      {name === 'stage-file' ? (
        <path d="M18.5 16.1v4.8M16.1 18.5h4.8" />
      ) : name === 'stage-all' ? (
        <path d="M16.3 16.3l4.4 4.4M20.7 16.3l-4.4 4.4" />
      ) : (
        <path d="M16.1 18.5h4.8" />
      )}
    </svg>
  );
}
