import {
  type CommitInfo,
  GRAPH_LANE_COUNT,
  type GraphRow as GraphRowData,
  issueNumbers,
  laneColorIndex,
  type RefInfo,
  sortCommitTags,
  stripTrailingIssueParens,
} from '@bayon/core';
import { Badge, cn, Hint } from '@bayon/design-system';
import {
  Archive,
  ArrowUp,
  BookKey,
  CircleDot,
  Cloud,
  FolderTree,
  GitBranch,
  GitMerge,
  Monitor,
  SeparatorHorizontal,
  Tag as TagIcon,
} from 'lucide-react';
import { type PointerEvent as ReactPointerEvent } from 'react';
import { Avatar } from '@/components/Avatar';
import { IssueChips, IssueText } from '@/components/IssueText';
import { RelativeTime } from '@/components/RelativeTime';
import { CommitHoverTip } from '@/features/graph/CommitHoverTipLazy';
import { DEFAULT_GRAPH_COLUMNS, type GraphColumns, useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';

const UNPUSHED_LABEL = 'This commit has not been pushed to the remote repository';

/** Reorder-mode trailing column — fits “Move” + `icon-sm` Hand, right-aligned. */
export const REORDER_HANDLE_WIDTH = 40;

export const ROW_HEIGHT = 32;
export const GRAPH_ROW_INSET_CLASS = 'px-1.5';
export const GUTTER_GAP = 8;
export const AUTHOR_COL_WIDTH = 112;
/** Cursor-tight lane pitch; compresses further when maxLane is high. */
export const LANE_WIDTH = 12;
export const LANE_WIDTH_MIN = 8;
export const GUTTER_MAX_WIDTH = 112;
export const GUTTER_BASE = 10;
export const NODE_RADIUS = 3.5;
/** Matches `group-hover/graph:scale-[1.55]` so scaled nodes don't cover text. */
export const NODE_HOVER_SCALE = 1.55;
const TAIL_HEIGHT = 22;
export const NODE_RING = 1.5;
export const NODE_HALO = 1;

export { laneColorIndex } from '@bayon/core';

export function laneColor(color: number, alpha?: number): string {
  const hsl = `var(--graph-${laneColorIndex(color)})`;
  return alpha === undefined ? `hsl(${hsl})` : `hsl(${hsl} / ${alpha})`;
}

export const laneX = (lane: number, laneWidth: number = LANE_WIDTH) =>
  NODE_RADIUS + NODE_RING + NODE_HALO + 1 + lane * laneWidth;

export function GraphTailDefs() {
  return (
    <svg width={0} height={0} className="absolute" aria-hidden>
      <defs>
        {Array.from({ length: GRAPH_LANE_COUNT }, (_, i) => (
          <linearGradient
            key={i}
            id={`graph-tail-${laneColorIndex(i)}`}
            x1="0"
            x2="1"
            y1="0"
            y2="0"
          >
            <stop offset="0" stopColor={laneColor(i)} stopOpacity={0.18} />
            <stop offset="0.55" stopColor={laneColor(i)} stopOpacity={0.07} />
            <stop offset="1" stopColor={laneColor(i)} stopOpacity={0.03} />
          </linearGradient>
        ))}
        {Array.from({ length: GRAPH_LANE_COUNT }, (_, i) => (
          <linearGradient
            key={`edge-${i}`}
            id={`graph-tail-edge-${laneColorIndex(i)}`}
            x1="0"
            x2="1"
            y1="0"
            y2="0"
          >
            <stop offset="0" stopColor={laneColor(i)} stopOpacity={0} />
            <stop offset="0.6" stopColor={laneColor(i)} stopOpacity={0} />
            <stop offset="1" stopColor={laneColor(i)} stopOpacity={0.32} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

export function laneWidthFor(maxLane: number): number {
  const fit = Math.floor((GUTTER_MAX_WIDTH - GUTTER_BASE) / (maxLane + 1));
  return Math.max(LANE_WIDTH_MIN, Math.min(LANE_WIDTH, fit));
}

export function gutterWidthFor(maxLane: number, laneWidth: number): number {
  return GUTTER_BASE + (maxLane + 1) * laneWidth;
}

/** Cursor wrap: message clears this lane's node (incl. hover scale). */
export function contentInsetFor(lane: number, laneWidth: number = LANE_WIDTH): number {
  return laneX(lane, laneWidth) + NODE_RADIUS * NODE_HOVER_SCALE + GUTTER_GAP;
}

/** Clear node + merge/passing/closing lanes so curves don't cover the message. */
export function contentInsetForRow(
  row: {
    node: { lane: number; merges: { lane: number }[]; closing: { lane: number }[] };
    passing: { lane: number }[];
  },
  laneWidth: number = LANE_WIDTH,
): number {
  let right = row.node.lane;
  for (const p of row.passing) right = Math.max(right, p.lane);
  for (const m of row.node.merges) right = Math.max(right, m.lane);
  for (const c of row.node.closing) right = Math.max(right, c.lane);
  return contentInsetFor(right, laneWidth);
}

const CY = ROW_HEIGHT / 2;
const STASH_ICON = 10;
/** Bleed past the row so adjacent virtual rows don't flash a seam on hover. */
const Y0 = -1;
const Y1 = ROW_HEIGHT + 1;
const NODE_HOVER_CLASS =
  'origin-center transition-transform duration-150 ease-out group-hover/graph:scale-[1.55]';

/** Hover a ref chip → thicken matching strokes via `[data-graph-lanes][data-emphasize]`. */
function emphasizeLane(from: EventTarget | null, color: number | null) {
  const root = from instanceof Element ? from.closest('[data-graph-lanes]') : null;
  if (!(root instanceof HTMLElement)) return;
  if (color == null) root.removeAttribute('data-emphasize');
  else root.setAttribute('data-emphasize', String(laneColorIndex(color)));
}

function GraphGutter({
  row,
  width,
  laneWidth,
  isStash,
  showTail,
  unpushed = false,
}: {
  row: GraphRowData;
  width: number;
  laneWidth: number;
  isStash: boolean;
  showTail: boolean;
  unpushed?: boolean;
}) {
  const { node, passing } = row;
  const x = (lane: number) => laneX(lane, laneWidth);
  const nx = Math.min(x(node.lane), width - NODE_RADIUS - NODE_RING - NODE_HALO - 1);
  const stroke = laneColor(node.color);
  const nodeColor = laneColorIndex(node.color);
  const nodeOrigin = { transformOrigin: `${nx}px ${CY}px` } as const;
  const nodeR = unpushed && !isStash ? 6 : node.isMerge ? NODE_RADIUS : NODE_RADIUS;
  const unpushedNode = unpushed && !isStash;
  return (
    <div
      data-graph-gutter
      className="pointer-events-none absolute top-0 left-0 z-[1] overflow-visible"
      style={{ width, height: ROW_HEIGHT }}
      aria-hidden={!unpushedNode}
    >
      <svg width={width} height={ROW_HEIGHT} className="overflow-visible">
        {showTail && (
          <>
            <rect
              data-graph-tail
              x={nx}
              y={CY - TAIL_HEIGHT / 2}
              width={Math.max(0, width - nx - 1)}
              height={TAIL_HEIGHT}
              rx={TAIL_HEIGHT / 2}
              fill={`url(#graph-tail-${nodeColor})`}
            />
            <rect
              x={nx + 0.5}
              y={CY - TAIL_HEIGHT / 2 + 0.5}
              width={Math.max(0, width - nx - 2)}
              height={TAIL_HEIGHT - 1}
              rx={(TAIL_HEIGHT - 1) / 2}
              fill="none"
              stroke={`url(#graph-tail-edge-${nodeColor})`}
              strokeWidth={1}
            />
          </>
        )}
        {passing.map((p) => (
          <line
            key={`p${p.lane}`}
            data-lane-color={laneColorIndex(p.color)}
            x1={x(p.lane)}
            y1={Y0}
            x2={x(p.lane)}
            y2={Y1}
            stroke={laneColor(p.color)}
            strokeWidth={1.5}
          />
        ))}
        {node.closing.map((c) => (
          <path
            key={`c${c.lane}`}
            data-lane-color={laneColorIndex(c.color)}
            d={`M ${x(c.lane)} ${Y0} C ${x(c.lane)} ${CY}, ${nx} ${CY * 0.4}, ${nx} ${CY}`}
            stroke={laneColor(c.color)}
            strokeWidth={1.5}
            fill="none"
          />
        ))}
        {node.merges.map((m) => (
          <path
            key={`m${m.lane}`}
            data-lane-color={laneColorIndex(m.color)}
            d={`M ${nx} ${CY} C ${x(m.lane)} ${CY * 1.6}, ${x(m.lane)} ${CY}, ${x(m.lane)} ${Y1}`}
            stroke={laneColor(m.color)}
            strokeWidth={1.5}
            fill="none"
          />
        ))}
        {node.hasIncoming && (
          <line
            data-lane-color={nodeColor}
            x1={nx}
            y1={Y0}
            x2={nx}
            y2={CY}
            stroke={stroke}
            strokeWidth={1.5}
          />
        )}
        {node.continues && (
          <line
            data-lane-color={nodeColor}
            x1={nx}
            y1={CY}
            x2={nx}
            y2={Y1}
            stroke={stroke}
            strokeWidth={1.5}
          />
        )}
        {isStash ? (
          <circle
            data-lane-color={nodeColor}
            cx={nx}
            cy={CY}
            r={NODE_RADIUS + 0.5}
            fill="hsl(var(--surface))"
            stroke={stroke}
            strokeWidth={1.5}
            strokeDasharray="2 1.5"
            className={NODE_HOVER_CLASS}
            style={nodeOrigin}
          />
        ) : unpushedNode || node.isMerge ? (
          <circle
            data-graph-node={unpushedNode ? 'unpushed' : 'merge'}
            data-lane-color={nodeColor}
            cx={nx}
            cy={CY}
            r={nodeR}
            fill="hsl(var(--surface))"
            stroke={stroke}
            strokeWidth={1.75}
            className={NODE_HOVER_CLASS}
            style={nodeOrigin}
          />
        ) : (
          <circle
            data-graph-node="commit"
            data-lane-color={nodeColor}
            cx={nx}
            cy={CY}
            r={NODE_RADIUS}
            fill={stroke}
            className={NODE_HOVER_CLASS}
            style={nodeOrigin}
          />
        )}
      </svg>
      {isStash && (
        <span
          role="img"
          aria-label="Stash"
          className="absolute flex items-center justify-center"
          style={{
            left: nx - STASH_ICON / 2,
            top: CY - STASH_ICON / 2,
            width: STASH_ICON,
            height: STASH_ICON,
            color: stroke,
          }}
        >
          <Archive className="size-2.5" />
        </span>
      )}
      {unpushedNode && (
        <Hint label={UNPUSHED_LABEL} side="right">
          <span
            role="img"
            aria-label={UNPUSHED_LABEL}
            data-graph-unpushed-node
            className="pointer-events-auto absolute flex items-center justify-center text-primary"
            style={{
              left: nx - nodeR,
              top: CY - nodeR,
              width: nodeR * 2,
              height: nodeR * 2,
            }}
          >
            <ArrowUp className="size-2.5" strokeWidth={2.75} aria-hidden />
          </span>
        </Hint>
      )}
    </div>
  );
}

export interface RefGroup {
  label: string;
  primary: RefInfo;
  local: boolean;
  remote: boolean;
  tag: boolean;
  detachedHead: boolean;
  stash?: boolean;
}

const groupRank = (g: RefGroup) =>
  g.detachedHead ? 0 : g.local ? 1 : g.remote ? 2 : g.stash ? 4 : 3;

export function groupRefs(refs: RefInfo[]): RefGroup[] {
  const out: RefGroup[] = [];
  const index = new Map<string, number>();
  const hasLocal = refs.some((r) => r.kind === 'localBranch');
  for (const ref of refs) {
    if (ref.kind === 'head') {
      if (!hasLocal) {
        out.push({
          label: 'HEAD',
          primary: ref,
          local: false,
          remote: false,
          tag: false,
          detachedHead: true,
        });
      }
    } else if (ref.kind === 'localBranch') {
      const i = index.get(ref.shorthand);
      if (i !== undefined) {
        out[i].local = true;
        out[i].primary = ref;
      } else {
        index.set(ref.shorthand, out.length);
        out.push({
          label: ref.shorthand,
          primary: ref,
          local: true,
          remote: false,
          tag: false,
          detachedHead: false,
        });
      }
    } else if (ref.kind === 'remoteBranch') {
      const base = ref.shorthand.split('/').slice(1).join('/') || ref.shorthand;
      const i = index.get(base);
      if (i !== undefined) {
        out[i].remote = true;
      } else {
        index.set(base, out.length);
        out.push({
          label: base,
          primary: ref,
          local: false,
          remote: true,
          tag: false,
          detachedHead: false,
        });
      }
    } else if (ref.kind === 'stash') {
      out.push({
        label: ref.shorthand,
        primary: ref,
        local: false,
        remote: false,
        tag: false,
        detachedHead: false,
        stash: true,
      });
    }
  }
  return out.sort((a, b) => groupRank(a) - groupRank(b));
}

/** Bare branch name. Remote is the cloud icon, not an `origin/` prefix. */
export function chipLabel(group: RefGroup): string {
  return group.label;
}

export function GhostBranchChips({
  refs,
  color,
  compact = true,
}: {
  refs: RefInfo[];
  color: number;
  compact?: boolean;
}) {
  const groups = groupRefs(refs);
  if (groups.length === 0) return null;
  const names = groups.map(chipLabel);
  const labels = compact && groups.length > 1 ? ['Shared history'] : names;
  return (
    <span
      data-branch-context
      role="group"
      aria-label={`Nearest containing branches: ${names.join(', ')}. Not refs at this commit.`}
      className="flex min-w-0 flex-wrap items-center gap-1"
    >
      {labels.map((label) => (
        <Badge
          key={label}
          className={cn(
            'min-w-0 border-dashed bg-surface',
            compact ? 'whitespace-nowrap' : 'max-w-full whitespace-normal',
          )}
          style={{ borderColor: laneColor(color), color: laneColor(color) }}
        >
          <GitBranch className="size-2.5 shrink-0" aria-hidden />
          <span
            className={cn(
              'font-mono',
              compact
                ? 'max-w-[var(--graph-context-max-width)] truncate'
                : '[overflow-wrap:anywhere]',
            )}
          >
            {label}
          </span>
        </Badge>
      ))}
    </span>
  );
}

export function RefChips({
  refs,
  isHead,
  color,
  worktrees,
  onCompareRef,
  onRefMenu,
  compact = true,
}: {
  refs: RefInfo[];
  isHead: boolean;
  color: number;
  worktrees?: ReadonlyMap<string, string>;
  onCompareRef: (ref: RefInfo) => void;
  onRefMenu: (event: React.MouseEvent, ref: RefInfo) => void;
  compact?: boolean;
}) {
  const groups = groupRefs(refs);
  if (groups.length === 0) return null;
  let headMarked = false;
  const shown = compact ? groups.slice(0, 1) : groups;
  const extra = compact ? Math.min(groups.length - 1, 2) : 0;
  return (
    <span
      role="group"
      aria-label={`Commit refs: ${groups.map((group) => group.primary.shorthand).join(', ')}`}
      className={cn(
        'flex items-center gap-1',
        compact ? 'max-w-[12rem] shrink-0' : 'min-w-0 flex-wrap',
      )}
    >
      {shown.map((group) => {
        const head = (isHead && group.local && !headMarked) || group.detachedHead;
        if (head) headMarked = true;
        const worktree = group.local ? worktrees?.get(group.label) : undefined;
        const filled = group.remote && !group.local;
        const comparable = !group.tag && !group.stash && !group.detachedHead && !head;
        const label = chipLabel(group);
        return (
          <span
            key={group.primary.name}
            className={cn('relative inline-flex min-w-0', extra > 0 && 'mr-0.5 pr-1')}
          >
            {extra >= 2 && (
              <span
                data-ref-stack
                aria-hidden
                className="absolute inset-0 translate-x-1 translate-y-0.5 rounded-pill border bg-surface"
                style={{ borderColor: laneColor(color) }}
              />
            )}
            {extra >= 1 && (
              <span
                data-ref-stack
                aria-hidden
                className="absolute inset-0 translate-x-0.5 translate-y-px rounded-pill border bg-surface"
                style={{ borderColor: laneColor(color) }}
              />
            )}
            <Badge
              tone="neutral"
              // Chip wears its lane color so a tip reads back to its line.
              style={
                group.stash
                  ? undefined
                  : filled
                    ? {
                        background: laneColor(color),
                        borderColor: laneColor(color),
                        color: `hsl(var(--graph-${laneColorIndex(color)}-foreground))`,
                      }
                    : {
                        background: 'hsl(var(--surface))',
                        borderColor: laneColor(color),
                        color: laneColor(color),
                      }
              }
              className={cn(
                'relative min-w-0 shrink',
                compact ? 'whitespace-nowrap' : 'max-w-full whitespace-normal',
                comparable && 'cursor-pointer hover:z-20 hover:shrink-0 hover:shadow-soft',
                group.stash && 'cursor-pointer border-dashed hover:!bg-surface-overlay',
                group.stash && compact && 'max-w-[11rem]',
              )}
              aria-label={
                group.stash
                  ? `${label}\nStash — click the row to see its files, right-click to apply, pop or drop`
                  : group.tag || group.detachedHead
                    ? group.detachedHead
                      ? 'HEAD is detached at this commit'
                      : label
                    : head
                      ? `${label} — current branch`
                      : `${label}${group.local ? ' · local' : ''}${group.remote ? ' · origin' : ''}${worktree ? ` · in worktree ${worktree}` : ''} — click to compare with current branch, right-click for actions`
              }
              onMouseEnter={(e) => {
                if (group.stash) return;
                emphasizeLane(e.currentTarget, color);
              }}
              onMouseLeave={(e) => emphasizeLane(e.currentTarget, null)}
              onClick={(e) => {
                if (!comparable) return;
                e.stopPropagation();
                onCompareRef(group.primary);
              }}
              onContextMenu={(e) => {
                if (group.detachedHead) return;
                e.preventDefault();
                e.stopPropagation();
                onRefMenu(e, group.primary);
              }}
            >
              {head && <CircleDot className="size-2.5 shrink-0" />}
              {group.tag && <TagIcon className="size-2.5 shrink-0" />}
              {group.stash && <Archive className="size-2.5 shrink-0" />}
              <span className={cn('font-mono', compact ? 'truncate' : '[overflow-wrap:anywhere]')}>
                {label}
              </span>
              {group.local && !worktree && !head && <Monitor className="size-2.5 shrink-0" />}
              {worktree && <FolderTree className="size-2.5 shrink-0" />}
              {group.remote && <Cloud className="size-2.5 shrink-0" />}
            </Badge>
          </span>
        );
      })}
    </span>
  );
}

function CommitTags({
  refs,
  onRefMenu,
}: {
  refs: RefInfo[];
  onRefMenu: (event: React.MouseEvent, ref: RefInfo) => void;
}) {
  const tags = sortCommitTags(refs);
  if (tags.length === 0) return null;
  const top = tags[0];
  const extra = Math.min(tags.length - 1, 2);
  const names = tags.map((tag) => tag.shorthand);
  return (
    <span
      className="relative mr-0.5 shrink-0 pr-1"
      aria-label={tags.length === 1 ? `Tag ${top.shorthand}` : `Tags ${names.join(', ')}`}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onRefMenu(event, top);
      }}
    >
      {extra >= 2 && (
        <span
          aria-hidden
          className="absolute inset-0 translate-x-1 translate-y-0.5 rounded-pill border border-accent-30 bg-accent-10"
        />
      )}
      {extra >= 1 && (
        <span
          aria-hidden
          className="absolute inset-0 translate-x-0.5 translate-y-px rounded-pill border border-accent-30 bg-accent-10"
        />
      )}
      <Badge tone="primary" className="relative">
        <TagIcon className="size-2.5 shrink-0" />
        <span className="max-w-[12ch] truncate font-mono">{top.shorthand}</span>
      </Badge>
    </span>
  );
}

interface Props {
  commit: CommitInfo;
  row: GraphRowData;
  branchContextRefs?: RefInfo[];
  gutterWidth: number;
  selected: boolean;
  laneWidth?: number;
  columns?: GraphColumns;
  showGutter?: boolean;
  showTail?: boolean;
  unpushed?: boolean;
  worktrees?: ReadonlyMap<string, string>;
  onSelect: (oid: string, event: React.MouseEvent) => void;
  onContextMenu: (event: React.MouseEvent, commit: CommitInfo) => void;
  onCompareRef: (ref: RefInfo, commit: CommitInfo) => void;
  onRefMenu: (event: React.MouseEvent, ref: RefInfo, commit: CommitInfo) => void;
  reorderMode?: boolean;
  canReorder?: boolean;
  /** Dim while this oid is in the active drag set. */
  reorderDragging?: boolean;
  /** Insert line above this row. */
  reorderInsertBefore?: boolean;
  /** Insert line below this row. */
  reorderInsertAfter?: boolean;
  /** Highlight as squash drop target. */
  reorderSquashTarget?: boolean;
  /** Non-matching find hit — dimmed and not selectable. */
  findDisabled?: boolean;
  /** When false, date cells size to content instead of a shared sample width. */
  equalDateWidth?: boolean;
  onReorderPointerDown?: (event: ReactPointerEvent, oid: string) => void;
}

export function CommitRow({
  commit,
  row,
  branchContextRefs = [],
  gutterWidth,
  selected,
  laneWidth = LANE_WIDTH,
  columns = DEFAULT_GRAPH_COLUMNS,
  showGutter = true,
  showTail = true,
  unpushed = false,
  worktrees,
  onSelect,
  onContextMenu: onRowContextMenu,
  onCompareRef,
  onRefMenu,
  reorderMode = false,
  canReorder = false,
  reorderDragging = false,
  reorderInsertBefore = false,
  reorderInsertAfter = false,
  reorderSquashTarget = false,
  findDisabled = false,
  equalDateWidth = true,
  onReorderPointerDown,
}: Props) {
  const authorAsAvatar = useUi((s) => s.graphAuthorMode) === 'avatar';
  const isMergeCommit = commit.parents.length > 1;
  const isStash = commit.refs.some((ref) => ref.kind === 'stash');
  const hasRefChips = groupRefs(commit.refs).length > 0;
  const contextRefs = !hasRefChips && !isStash ? branchContextRefs : [];
  const hasCardRefs = hasRefChips || contextRefs.length > 0;
  const showDateCol = columns.date || reorderMode;
  const reorderLocked = reorderMode && !canReorder;
  const rowInactive = findDisabled || reorderLocked;
  const wrapInset = showGutter
    ? contentInsetForRow(row, laneWidth) +
      (unpushed && !isStash ? (6 - NODE_RADIUS) * NODE_HOVER_SCALE : 0)
    : 0;
  return (
    <div
      role="row"
      aria-selected={selected}
      aria-disabled={rowInactive || undefined}
      data-graph-oid={commit.oid}
      className={cn(
        'group/graph relative flex h-8 select-none items-center gap-1.5 overflow-visible rounded-list text-sm',
        GRAPH_ROW_INSET_CLASS,
        rowInactive ? 'cursor-default opacity-quiet' : 'cursor-pointer',
        commit.isHead && 'font-medium',
        reorderDragging && 'opacity-quiet',
        reorderSquashTarget
          ? 'bg-list-press'
          : selected
            ? 'bg-list-selected'
            : !rowInactive && 'hover:bg-list-hover',
      )}
      onClick={(e) => {
        if (findDisabled) return;
        if (reorderLocked && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
        onSelect(commit.oid, e);
      }}
      onContextMenu={(e) => {
        if (findDisabled || reorderLocked) {
          e.preventDefault();
          return;
        }
        onRowContextMenu(e, commit);
      }}
    >
      {reorderInsertBefore && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-2 top-0 z-10 h-0.5 -translate-y-1/2 rounded-pill bg-primary"
        />
      )}
      {reorderInsertAfter && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-2 bottom-0 z-10 h-0.5 translate-y-1/2 rounded-pill bg-primary"
        />
      )}
      <div className="relative flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-visible self-stretch">
        {showGutter && (
          <GraphGutter
            row={row}
            width={gutterWidth}
            laneWidth={laneWidth}
            isStash={isStash}
            showTail={showTail}
            unpushed={unpushed}
          />
        )}
        <CommitHoverTip
          commit={commit}
          disabled={rowInactive || reorderMode}
          side="right"
          refChips={
            hasCardRefs ? (
              <div className="flex min-w-0 flex-col gap-1">
                <RefChips
                  refs={commit.refs}
                  isHead={commit.isHead}
                  color={row.node.color}
                  worktrees={worktrees}
                  onCompareRef={(ref) => onCompareRef(ref, commit)}
                  onRefMenu={(e, ref) => onRefMenu(e, ref, commit)}
                  compact={false}
                />
                {contextRefs.length > 0 && (
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-muted">Nearest containing branches</span>
                    <GhostBranchChips refs={contextRefs} color={row.node.color} compact={false} />
                  </div>
                )}
              </div>
            ) : null
          }
        >
          <div
            data-graph-wrap
            className="relative flex h-full min-w-0 flex-1 items-center gap-1.5"
            style={{ marginLeft: wrapInset }}
          >
            {commit.isHead && commit.refs.length === 0 && <Badge tone="primary">HEAD</Badge>}
            {authorAsAvatar && (
              <Avatar
                name={commit.author.name}
                email={commit.author.email}
                size={16}
                className="shrink-0"
              />
            )}
            {columns.message ? (
              <>
                {isMergeCommit && <GitMerge className="size-3.5 shrink-0 text-faint" />}
                <span
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-1.5',
                    isMergeCommit && !selected && 'text-muted',
                  )}
                >
                  <span className="min-w-0 select-text truncate">
                    {commit.summary ? (
                      <IssueText
                        text={stripTrailingIssueParens(commit.summary)}
                        issues={issueNumbers(commit.summary, commit.body)}
                      />
                    ) : (
                      <span className="text-faint">(no message)</span>
                    )}
                  </span>
                  <IssueChips summary={commit.summary} body={commit.body} />
                  {!columns.author && !authorAsAvatar && (
                    <span
                      className="max-w-[7rem] shrink-0 select-text truncate text-[11px] text-muted"
                      title={`${commit.author.name} <${commit.author.email}>`}
                    >
                      {commit.author.name}
                    </span>
                  )}
                </span>
              </>
            ) : (
              <span className="min-w-0 flex-1" />
            )}
            {contextRefs.length > 0 && !rowInactive && !reorderMode && (
              <span
                className={cn(
                  'min-w-0 shrink-0',
                  selected ? 'inline-flex' : 'hidden group-hover/graph:inline-flex',
                )}
              >
                <GhostBranchChips refs={contextRefs} color={row.node.color} />
              </span>
            )}
            <RefChips
              refs={commit.refs}
              isHead={commit.isHead}
              color={row.node.color}
              worktrees={worktrees}
              onCompareRef={(ref) => onCompareRef(ref, commit)}
              onRefMenu={(e, ref) => onRefMenu(e, ref, commit)}
            />
            <CommitTags refs={commit.refs} onRefMenu={(e, ref) => onRefMenu(e, ref, commit)} />
            {columns.author && !authorAsAvatar && (
              <span
                className="shrink-0 select-text truncate text-[11px] text-muted"
                style={{ width: AUTHOR_COL_WIDTH }}
                title={`${commit.author.name} <${commit.author.email}>`}
              >
                {commit.author.name}
              </span>
            )}
            {columns.hash && (
              <button
                type="button"
                className={cn(
                  'w-14 shrink-0 rounded-shape-sm px-1 font-mono text-[11px] text-faint hover:bg-surface-overlay hover:text-foreground active:bg-plate',
                  columns.message ? 'text-right' : 'text-left',
                )}
                title="Copy full hash"
                onClick={(e) => {
                  e.stopPropagation();
                  void copyToClipboard(commit.oid, 'Commit hash copied');
                }}
              >
                {commit.shortOid.slice(0, 7)}
              </button>
            )}
            {showDateCol &&
              (reorderMode ? (
                <span
                  className="flex shrink-0 items-center justify-end"
                  style={{ width: REORDER_HANDLE_WIDTH }}
                >
                  {canReorder ? (
                    <Hint label="Drag to reorder" side="left">
                      <button
                        type="button"
                        aria-label={`Drag to reorder ${commit.shortOid.slice(0, 7)}`}
                        className="inline-flex size-7 touch-none cursor-grab items-center justify-center rounded-shape-sm text-faint hover:bg-surface-overlay hover:text-foreground active:cursor-grabbing active:bg-plate"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onReorderPointerDown?.(e, commit.oid);
                        }}
                      >
                        <SeparatorHorizontal className="size-3.5" aria-hidden />
                      </button>
                    </Hint>
                  ) : (
                    <span
                      className="inline-flex size-7 items-center justify-center text-chrome-faint-40"
                      aria-hidden
                    >
                      <BookKey className="size-3.5" />
                    </span>
                  )}
                </span>
              ) : (
                <RelativeTime
                  time={commit.author.time}
                  side="left"
                  equalWidth={equalDateWidth}
                  className="select-text text-[11px] text-faint"
                  hintDisabled
                />
              ))}
          </div>
        </CommitHoverTip>
      </div>
    </div>
  );
}
