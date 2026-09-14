import { Badge, Button, cn, Hint } from '@angkorgit/design-system';
import { AlertTriangle, CircleCheck, FileDiff, MessageCircleCode, Pencil } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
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

function WipCountBadge({
  tone,
  count,
  noun,
  icon,
}: {
  tone: 'danger' | 'success' | 'info';
  count: number;
  noun: string;
  icon: ReactNode;
}) {
  const label = `${count} ${noun}`;
  return (
    <Hint label={label}>
      <Badge tone={tone} aria-label={label} className="gap-0.5 px-1.5 tabular-nums">
        {count}
        {icon}
      </Badge>
    </Hint>
  );
}

export function WipRow({
  gutterWidth,
  gutterGap = GUTTER_GAP,
  showRefs = true,
  showGutter = true,
  /** Reserve the graph date / Move column so badges line up with commit rows. */
  trailingWidth,
}: {
  gutterWidth: number;
  gutterGap?: number;
  showRefs?: boolean;
  showGutter?: boolean;
  trailingWidth?: number;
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

  const focusMessageButton = (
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
        <MessageCircleCode className="size-3.5" />
      </Button>
    </Hint>
  );

  return (
    <div
      role="row"
      aria-selected={selectedOid === null}
      aria-label={`${counts.total} uncommitted file change${counts.total === 1 ? '' : 's'}`}
      onClick={focusWorkingCopy}
      className={cn(
        'sticky top-0 z-10 flex cursor-pointer select-none items-center gap-2 overflow-hidden border-b border-dashed border-primary/40 pr-3 text-sm',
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
          style={{ width: gutterWidth + gutterGap, height: ROW_HEIGHT }}
        >
          <svg width={gutterWidth + gutterGap} height={ROW_HEIGHT} aria-hidden>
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
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-primary">
        {counts.total} uncommitted file change{counts.total === 1 ? '' : 's'}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {focusMessageButton}
        {counts.conflicted > 0 && (
          <WipCountBadge
            tone="danger"
            count={counts.conflicted}
            noun="conflicted"
            icon={<AlertTriangle className="size-3" aria-hidden />}
          />
        )}
        {counts.staged > 0 && (
          <WipCountBadge
            tone="success"
            count={counts.staged}
            noun="staged"
            icon={<CircleCheck className="size-3" aria-hidden />}
          />
        )}
        {counts.unstaged > 0 && (
          <WipCountBadge
            tone="info"
            count={counts.unstaged}
            noun="modified"
            icon={<FileDiff className="size-3" aria-hidden />}
          />
        )}
      </span>
    </div>
  );
}
