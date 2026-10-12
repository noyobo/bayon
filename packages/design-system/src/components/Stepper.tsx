import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type * as React from 'react';
import { cn } from '../lib/cn';
import { Button } from './Button';
import { Hint } from './Tooltip';

export interface StepperProps {
  /** Zero-based position; the readout shows `index + 1`. */
  index: number;
  count: number;
  /**
   * What is being stepped through — "File", "Conflict", "Match". Capitalised; it leads the
   * readout and, lowercased, the two button labels ("Previous file").
   */
  noun: string;
  /** Left / right for moving between documents, up / down for moving inside one. */
  axis?: 'x' | 'y';
  /** The caller's `onStep` cycles past the ends, so neither button is ever disabled. */
  wrap?: boolean;
  /** `count` is a floor, not a total — the readout gets a trailing `+`. */
  truncated?: boolean;
  canPrevious?: boolean;
  canNext?: boolean;
  prevHint: React.ReactNode;
  nextHint: React.ReactNode;
  onStep: (delta: 1 | -1) => void;
  className?: string;
  readoutContent?: React.ReactNode;
}

/**
 * Previous / position / next, as one bordered control.
 *
 * Every list that can be walked one item at a time uses this: the diff and multi-diff file
 * toolbars, the conflict resolver's file and conflict steppers, and graph find. They had drifted
 * into two shapes (a bare row and this pill) with their own chevron sizes.
 */
export function Stepper({
  index,
  count,
  noun,
  axis = 'x',
  wrap = false,
  truncated = false,
  canPrevious,
  canNext,
  prevHint,
  nextHint,
  onStep,
  className,
  readoutContent,
}: StepperProps) {
  const Prev = axis === 'x' ? ChevronLeft : ChevronUp;
  const Next = axis === 'x' ? ChevronRight : ChevronDown;
  const atStart = canPrevious === undefined ? !wrap && index <= 0 : !canPrevious;
  const atEnd = canNext === undefined ? !wrap && index >= count - 1 : !canNext;
  const position = index < 0 ? '—' : index + 1;
  const readout = `${noun} ${position} of ${count}${truncated ? '+' : ''}`;

  return (
    <span
      role="group"
      aria-label={truncated ? `${readout.slice(0, -1)} or more` : readout}
      className={cn(
        // h-7 matches the icon-sm toolbar buttons it sits beside, so the pill lines up.
        'flex h-7 shrink-0 items-center gap-0.5 rounded-shape border border-border-subtle bg-surface-raised px-1',
        className,
      )}
    >
      <Hint label={prevHint}>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-6"
          aria-label={`Previous ${noun.toLowerCase()}`}
          disabled={atStart}
          onClick={() => onStep(-1)}
        >
          <Prev className="size-3.5" />
        </Button>
      </Hint>
      {readoutContent ?? (
        <span
          aria-hidden
          className="whitespace-nowrap px-1 text-[10px] font-medium tabular-nums text-muted"
        >
          {noun} {/* Reserve the widest index width so neither chevron shifts on repeat clicks. */}
          <span
            className="inline-block text-right"
            style={{ minWidth: `${String(count).length}ch` }}
          >
            {position}
          </span>{' '}
          of {count}
          {truncated ? '+' : ''}
        </span>
      )}
      <Hint label={nextHint}>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-6"
          aria-label={`Next ${noun.toLowerCase()}`}
          disabled={atEnd}
          onClick={() => onStep(1)}
        >
          <Next className="size-3.5" />
        </Button>
      </Hint>
    </span>
  );
}
