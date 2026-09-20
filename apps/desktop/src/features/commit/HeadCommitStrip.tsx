import { Button, cn, Hint } from '@bayon/design-system';
import { GitCommitHorizontal, Undo2 } from 'lucide-react';
import { RelativeTime } from '@/components/RelativeTime';

export type HeadCommitStripMode = 'last' | 'amending';
export type HeadCommitStripAppearance = 'strip' | 'card' | 'flush';

type HeadCommitStripProps = {
  mode: HeadCommitStripMode;
  summary: string;
  shortOid: string;
  authorTime?: number;
  showUndo?: boolean;
  undoDisabled?: boolean;
  onUndo?: () => void;
  /** `strip` = Working Copy rail; `card` = dialog inset; `flush` = dialog bottom bleed. */
  appearance?: HeadCommitStripAppearance;
  className?: string;
};

const appearanceClass: Record<HeadCommitStripAppearance, string> = {
  strip: 'border-t border-border-subtle bg-surface/40',
  card: 'rounded-md border border-border-subtle',
  flush: '-mx-panel -mb-panel rounded-b-lg border-t border-border-subtle bg-surface/40 px-panel',
};

/** Last commit / Amending rail shared by Working Copy and the commit box dialog. */
export function HeadCommitStrip({
  mode,
  summary,
  shortOid,
  authorTime,
  showUndo = false,
  undoDisabled = false,
  onUndo,
  appearance = 'strip',
  className,
}: HeadCommitStripProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-panel-gap px-panel py-panel-gap',
        appearanceClass[appearance],
        className,
      )}
    >
      <div
        className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
        aria-hidden
      >
        <GitCommitHorizontal className="size-3" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-faint">
          {mode === 'last' ? 'Last commit' : 'Amending'}
        </div>
        <div className="truncate text-xs font-medium text-foreground">{summary}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
          <span className="font-mono tabular-nums text-faint">{shortOid}</span>
          {authorTime != null && (
            <>
              <span className="text-border-subtle" aria-hidden>
                ·
              </span>
              <RelativeTime time={authorTime} />
            </>
          )}
        </div>
      </div>
      {showUndo && onUndo && (
        <Hint
          label={
            undoDisabled
              ? 'Undo is disabled while the repository is being updated'
              : 'Put this unpushed commit back into Changes'
          }
        >
          <Button
            variant={appearance === 'card' ? 'ghost' : 'outline'}
            size="sm"
            aria-label="Undo commit"
            disabled={undoDisabled}
            onClick={onUndo}
          >
            <Undo2 className="size-3" /> Undo
          </Button>
        </Hint>
      )}
    </div>
  );
}
