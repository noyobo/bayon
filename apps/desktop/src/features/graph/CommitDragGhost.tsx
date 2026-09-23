import { cn } from '@bayon/design-system';

/** Desktop-style floating commit card while dragging in Reorder mode. */
export function CommitDragGhost({
  summary,
  shortOid,
  count,
  tip,
  x,
  y,
}: {
  summary: string;
  shortOid: string;
  count: number;
  tip: string | null;
  x: number;
  y: number;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[200]"
      style={{ left: x + 12, top: y + 16 }}
    >
      <div className="relative">
        {count > 1 && (
          <div
            className="absolute inset-0 rounded-shape border border-border bg-surface shadow-soft"
            style={{ transform: 'translate(6px, 5px)', zIndex: 0 }}
          />
        )}
        {count > 2 && (
          <div
            className="absolute inset-0 rounded-shape border border-border bg-surface shadow-soft"
            style={{ transform: 'translate(11px, 9px)', zIndex: -1 }}
          />
        )}
        <div
          className={cn(
            'relative z-[1] flex h-9 min-w-[220px] max-w-[300px] items-center gap-2 rounded-shape border border-border bg-surface px-2.5 text-sm shadow-soft',
          )}
        >
          <span className="shrink-0 font-mono text-[11px] text-faint">{shortOid}</span>
          <span className="min-w-0 flex-1 truncate">{summary || '(no message)'}</span>
        </div>
        <span className="absolute -top-2 left-4 z-[2] flex size-[18px] items-center justify-center rounded-pill bg-danger text-[11px] font-medium text-danger-foreground">
          {count}
        </span>
      </div>
      {tip && (
        <div className="mt-1.5 w-fit rounded-shape-sm border border-border bg-surface-overlay px-1.5 py-0.5 text-[11px] text-foreground shadow-soft">
          {tip}
        </div>
      )}
    </div>
  );
}
