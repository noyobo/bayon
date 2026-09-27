import { Button, cn, Hint } from '@bayon/design-system';
import { GitCommitHorizontal, Undo2 } from 'lucide-react';
import { RelativeTime } from '@/components/RelativeTime';

export type HeadCommitStripMode = 'last' | 'amending';
export type HeadCommitStripAppearance = 'strip' | 'flush';

type HeadCommitStripProps = {
  mode: HeadCommitStripMode;
  summary: string;
  shortOid: string;
  authorTime?: number;
  showUndo?: boolean;
  undoDisabled?: boolean;
  onUndo?: () => void;
  /** `strip` = Working Copy rail; `flush` = dialog bottom bleed when Amending. */
  appearance?: HeadCommitStripAppearance;
  className?: string;
};

const appearanceClass: Record<HeadCommitStripAppearance, string> = {
  strip: 'border-t border-border-subtle bg-chrome-surface-40 px-panel',
  flush:
    '-mx-dialog-inset -mb-dialog-inset rounded-b-shape-lg border-t border-border-subtle bg-chrome-surface-40 px-dialog-inset',
};

/** Last commit (Working Copy) / Amending (commit box when Amend is on). */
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
        'flex shrink-0 items-center gap-panel-gap py-panel-gap',
        appearanceClass[appearance],
        className,
      )}
    >
      <div
        className="flex size-6 shrink-0 items-center justify-center rounded-shape bg-accent-10 text-primary"
        aria-hidden
      >
        <GitCommitHorizontal className="size-3" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-faint">
          {mode === 'last' ? 'Last commit' : 'Amending'}
        </div>
        <div className="select-text truncate text-xs font-medium text-foreground">{summary}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted">
          <span className="select-text font-mono tabular-nums text-faint">{shortOid}</span>
          {authorTime != null && (
            <>
              <span className="text-border-subtle" aria-hidden>
                ·
              </span>
              <RelativeTime time={authorTime} className="select-text" />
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
            variant="ghost"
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
