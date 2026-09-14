import { Badge, Button, cn, Hint } from '@angkorgit/design-system';
import { Pencil, TextCursorInput } from 'lucide-react';
import { useMemo } from 'react';
import { stickyGlassClass } from '@/components/StickyListHeader';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { fileViewFollowsSubject } from '@/features/ui/workspace';
import { modKey } from '@/shared/utils';
import {
  AVATAR_SIZE,
  GUTTER_GAP,
  laneX,
  NODE_HALO,
  NODE_RING,
  REF_COL_WIDTH,
  ROW_HEIGHT,
} from './GraphRow';
import { useGraph } from './store';

export function WipRow({
  gutterWidth,
  showRefs = true,
  showGutter = true,
}: {
  gutterWidth: number;
  showRefs?: boolean;
  showGutter?: boolean;
}) {
  const status = useRepo((s) => s.status);
  const conflicts = useRepo((s) => s.conflicts);
  const select = useGraph((s) => s.select);
  const selectedOid = useGraph((s) => s.selectedOid);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);

  const counts = useMemo(() => {
    const files = status?.files ?? [];
    return {
      total: files.length,
      staged: files.filter((f) => f.staged).length,
      unstaged: files.filter((f) => f.unstaged).length,
      conflicted: conflicts.length,
    };
  }, [status, conflicts]);

  if (counts.total === 0) return null;

  const focusWorkingCopy = () => {
    select(null);
    const ui = useUi.getState();
    if (!fileViewFollowsSubject(ui.fileView)) closeCenterDiff();
  };

  return (
    <div
      role="row"
      aria-selected={selectedOid === null}
      aria-label={`${counts.total} uncommitted file change${counts.total === 1 ? '' : 's'}`}
      onClick={focusWorkingCopy}
      className={cn(
        'sticky top-0 z-10 flex cursor-pointer select-none items-center gap-2 overflow-hidden border-b border-dashed border-primary/40 pr-4 text-sm',
        showRefs ? 'pl-1' : 'pl-4',
        stickyGlassClass,
        'transition-colors hover:bg-primary/10',
        selectedOid === null && 'bg-primary/10',
      )}
      style={{ height: ROW_HEIGHT }}
    >
      {showRefs && <span className="h-full shrink-0" style={{ width: REF_COL_WIDTH }} />}
      {showGutter && (
        <div
          className="relative shrink-0"
          style={{ width: gutterWidth + GUTTER_GAP, height: ROW_HEIGHT }}
        >
          <svg width={gutterWidth + GUTTER_GAP} height={ROW_HEIGHT} aria-hidden>
            <line
              x1={laneX(0)}
              y1={ROW_HEIGHT / 2}
              x2={laneX(0)}
              y2={ROW_HEIGHT}
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              strokeDasharray="3 3"
            />
          </svg>
          <span
            aria-hidden
            className="absolute flex items-center justify-center overflow-hidden rounded-full text-primary"
            style={{
              left: laneX(0) - AVATAR_SIZE / 2,
              top: ROW_HEIGHT / 2 - AVATAR_SIZE / 2,
              width: AVATAR_SIZE,
              height: AVATAR_SIZE,
              boxShadow: `0 0 0 ${NODE_HALO}px hsl(var(--background)), 0 0 0 ${NODE_HALO + NODE_RING}px hsl(var(--primary))`,
              background: 'hsl(var(--surface))',
              outline: '1.5px dashed hsl(var(--primary))',
              outlineOffset: -1.5,
            }}
          >
            <Pencil className="size-3" />
          </span>
        </div>
      )}
      <span className="shrink-0 font-mono text-xs text-primary">// WIP</span>
      <span className="ml-auto flex shrink-0 items-center gap-1">
        {counts.conflicted > 0 && <Badge tone="danger">{counts.conflicted} conflicted</Badge>}
        {counts.staged > 0 && <Badge tone="success">{counts.staged} staged</Badge>}
        {counts.unstaged > 0 && <Badge tone="info">{counts.unstaged} modified</Badge>}
        <Hint label={`Focus commit message (${modKey()}G)`}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Focus commit message"
            onClick={(event) => {
              event.stopPropagation();
              focusWorkingCopy();
              useUi.getState().focusCommitSummary();
            }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <TextCursorInput className="size-3.5" />
          </Button>
        </Hint>
      </span>
    </div>
  );
}
