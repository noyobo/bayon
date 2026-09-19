import { Badge, Button, cn, Hint } from '@angkorgit/design-system';
import { AlertTriangle, CircleCheck, FileDiff, MessageCircleCode, Pencil } from 'lucide-react';
import { type ReactNode } from 'react';
import { stickyGlassClass } from '@/components/StickyListHeader';
import { focusOrOpenCommitBox } from '@/features/commit/openCommitBox';
import { useRepo } from '@/features/repository/store';
import { switchDesktopSurface } from '@/features/ui/desktopSurface';
import { useUi } from '@/features/ui/store';
import { fileViewFollowsSubject } from '@/features/ui/workspace';
import { modKey } from '@/shared/utils';
import {
  contentInsetFor,
  GRAPH_ROW_INSET_CLASS,
  LANE_WIDTH,
  laneX,
  NODE_HALO,
  NODE_RADIUS,
  NODE_RING,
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
  showGutter = true,
  /** HEAD commit lane — dashed connector targets this lane. */
  headLane = 0,
  laneWidth = LANE_WIDTH,
  /** Reserved for date / Move column alignment with commit rows. */
  trailingWidth: _trailingWidth,
}: {
  gutterWidth: number;
  showGutter?: boolean;
  headLane?: number;
  laneWidth?: number;
  trailingWidth?: number;
}) {
  const status = useRepo((s) => s.status);
  const conflicts = useRepo((s) => s.conflicts);
  const select = useGraph((s) => s.select);
  const selectedOid = useGraph((s) => s.selectedOid);
  const closeCenterDiff = useUi((s) => s.closeCenterDiff);

  const files = status?.files ?? [];
  const counts = {
    total: files.length,
    staged: files.filter((f) => f.staged).length,
    unstaged: files.filter((f) => f.unstaged).length,
    conflicted: conflicts.length,
  };

  if (counts.total === 0) return null;

  const focusWorkingCopy = () => {
    const ui = useUi.getState();
    if (ui.workspaceLayout === 'desktop' && ui.desktopSurface === 'history') {
      switchDesktopSurface('changes');
      return;
    }
    select(null);
    if (!fileViewFollowsSubject(ui.fileView)) closeCenterDiff();
  };

  const focusMessageButton = (
    <Hint label={`Commit message (${modKey()}G)`}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Commit message"
        onClick={(event) => {
          event.stopPropagation();
          focusWorkingCopy();
          focusOrOpenCommitBox();
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <MessageCircleCode className="size-3.5" />
      </Button>
    </Hint>
  );

  const cx = laneX(headLane, laneWidth);
  const cy = ROW_HEIGHT / 2;
  const nodeR = NODE_RADIUS + 0.5;
  const wrapInset = showGutter ? contentInsetFor(headLane, laneWidth) : 0;

  return (
    <div
      role="row"
      aria-selected={selectedOid === null}
      aria-label={`${counts.total} uncommitted file change${counts.total === 1 ? '' : 's'}`}
      onClick={focusWorkingCopy}
      className={cn(
        'sticky top-0 z-10 flex cursor-pointer select-none items-center gap-2 overflow-visible border-b border-dashed border-primary/40 text-sm',
        GRAPH_ROW_INSET_CLASS,
        stickyGlassClass,
        'transition-colors hover:bg-primary/10',
        selectedOid === null && 'bg-primary/10',
      )}
      style={{ height: ROW_HEIGHT }}
    >
      <div className="relative flex h-full min-w-0 flex-1 items-center gap-2 overflow-visible self-stretch">
        {showGutter && (
          <div
            data-graph-gutter
            className="pointer-events-none absolute top-0 left-0 z-[1] overflow-visible"
            style={{ width: gutterWidth, height: ROW_HEIGHT }}
            aria-hidden
          >
            <svg width={gutterWidth} height={ROW_HEIGHT} className="overflow-visible">
              {/* Full-height dashed rail: top of WIP → node → into HEAD below */}
              <line
                x1={cx}
                y1={-1}
                x2={cx}
                y2={ROW_HEIGHT + 8}
                stroke="hsl(var(--primary))"
                strokeWidth={1.5}
                strokeDasharray="3 3"
              />
              <circle
                cx={cx}
                cy={cy}
                r={nodeR}
                fill="hsl(var(--surface))"
                stroke="hsl(var(--primary))"
                strokeWidth={NODE_RING}
                strokeDasharray="2 1.5"
              />
            </svg>
            <span
              aria-hidden
              className="pointer-events-none absolute flex items-center justify-center text-primary"
              style={{
                left: cx - NODE_RADIUS,
                top: cy - NODE_RADIUS,
                width: NODE_RADIUS * 2,
                height: NODE_RADIUS * 2,
                boxShadow: `0 0 0 ${NODE_HALO}px hsl(var(--background))`,
              }}
            >
              <Pencil className="size-2" />
            </span>
          </div>
        )}
        <div
          data-graph-wrap
          className="relative flex h-full min-w-0 flex-1 items-center gap-2"
          style={{ marginLeft: wrapInset }}
        >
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
      </div>
    </div>
  );
}
