import { Button, Hint, Kbd, Spinner } from '@bayon/design-system';
import { ArrowLeft, X } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Standard pane close: a ghost icon-sm X. Default hint reads "<label> Esc" since
 * every one of these views closes on Escape. Pass `hint` to say something else.
 */
export function PaneCloseButton({
  onClose,
  label = 'Close',
  hint,
}: {
  onClose: () => void;
  label?: string;
  hint?: ReactNode;
}) {
  return (
    <Hint
      label={
        hint ?? (
          <span className="flex items-center gap-1">
            {label} <Kbd>Esc</Kbd>
          </span>
        )
      }
    >
      <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClose}>
        <X className="size-4" />
      </Button>
    </Hint>
  );
}

/** Leave Blame or File history for the same file's diff. Diff itself has no close. */
export function BackToDiffButton({ onBack }: { onBack: () => void }) {
  return (
    <Hint
      side="left"
      label={
        <span className="flex items-center gap-1">
          Back to diff <Kbd>Esc</Kbd>
        </span>
      }
    >
      <Button variant="ghost" size="icon-sm" aria-label="Back to diff" onClick={onBack}>
        <ArrowLeft className="size-4" />
      </Button>
    </Hint>
  );
}

/** Centered spinner for a pane whose content is still loading. */
export function DiffLoading() {
  return (
    <div className="flex h-full items-center justify-center">
      <Spinner className="size-5" />
    </div>
  );
}

/** Centered load error. A Retry shows when the caller can re-run the fetch. */
export function DiffLoadError({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
      <p className="max-w-md text-center text-sm text-danger [overflow-wrap:anywhere]">{error}</p>
      {onRetry ? (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
