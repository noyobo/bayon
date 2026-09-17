import type { CommitInfo, GraphRow as GraphRowData, RefInfo } from '@angkorgit/core';
import { issueNumbers, sortCommitTags, stripTrailingIssueParens } from '@angkorgit/core';
import { Badge, cn, Hint } from '@angkorgit/design-system';
import {
  Archive,
  ArrowUp,
  BookKey,
  Check,
  Cloud,
  FolderTree,
  GitMerge,
  Monitor,
  SeparatorHorizontal,
  Tag as TagIcon,
} from 'lucide-react';
import { type PointerEvent as ReactPointerEvent } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { IssueChips, IssueText } from '@/components/IssueText';
import { RelativeTime } from '@/components/RelativeTime';
import { DEFAULT_GRAPH_COLUMNS, type GraphColumns } from '@/features/ui/store';

const UNPUSHED_LABEL = 'This commit has not been pushed to the remote repository';

/** Reorder-mode trailing column — fits “Move” + `icon-sm` Hand, right-aligned. */
export const REORDER_HANDLE_WIDTH = 40;

export const ROW_HEIGHT = 32;
export const GRAPH_ROW_INSET_CLASS = 'px-1.5';
export const REF_COL_WIDTH = 150;
export const GUTTER_GAP = 10;
export const AUTHOR_COL_WIDTH = 112;
const OVERFLOW_BADGE_WIDTH = 34;
const CHAR_WIDTH = 6.4;
const CHIP_PADDING = 18;
const CHIP_ICON = 14;
export const LANE_WIDTH = 20;
export const LANE_WIDTH_MIN = 11;
export const GUTTER_MAX_WIDTH = 190;
export const GUTTER_BASE = 18;
const NODE_RADIUS = 4;
export const AVATAR_SIZE = 20;
const TAIL_HEIGHT = 22;
export const NODE_RING = 2;
export const NODE_HALO = 1.5;

export function laneColor(color: number): string {
  return `hsl(var(--graph-${color % 10}))`;
}

export const laneX = (lane: number, laneWidth: number = LANE_WIDTH) =>
  AVATAR_SIZE / 2 + NODE_RING + NODE_HALO + 1 + lane * laneWidth;

export function GraphTailDefs() {
  return (
    <svg width={0} height={0} className="absolute" aria-hidden>
      <defs>
        {Array.from({ length: 10 }, (_, i) => (
          <linearGradient key={i} id={`graph-tail-${i}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor={laneColor(i)} stopOpacity={0.18} />
            <stop offset="0.55" stopColor={laneColor(i)} stopOpacity={0.07} />
            <stop offset="1" stopColor={laneColor(i)} stopOpacity={0.03} />
          </linearGradient>
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <linearGradient key={`edge-${i}`} id={`graph-tail-edge-${i}`} x1="0" x2="1" y1="0" y2="0">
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

/** Preview single-avatar gutter — square with the row (`ROW_HEIGHT`), no trailing gap. */
export const COMPACT_GUTTER_WIDTH = ROW_HEIGHT;
export const COMPACT_GUTTER_GAP = 0;
const CY = ROW_HEIGHT / 2;

function StashNode({ color }: { color?: number }) {
  return (
    <span
      role="img"
      aria-label="Stash"
      className="flex items-center justify-center"
      style={{
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        color: color === undefined ? 'hsl(var(--muted-foreground))' : laneColor(color),
      }}
    >
      <Archive className="size-3" />
    </span>
  );
}

function GraphGutter({
  row,
  width,
  laneWidth,
  author,
  hasRefs,
  isStash,
  showTail,
  gap = GUTTER_GAP,
}: {
  row: GraphRowData;
  width: number;
  laneWidth: number;
  author: CommitInfo['author'];
  hasRefs: boolean;
  isStash: boolean;
  showTail: boolean;
  gap?: number;
}) {
  const { node, passing } = row;
  const x = (lane: number) => laneX(lane, laneWidth);
  const nx = Math.min(x(node.lane), width - AVATAR_SIZE / 2 - NODE_RING - NODE_HALO - 1);
  const total = width + gap;
  return (
    <div
      data-graph-gutter
      className="relative shrink-0 overflow-hidden"
      style={{ width: total, height: ROW_HEIGHT }}
    >
      <svg width={total} height={ROW_HEIGHT} aria-hidden>
        {showTail && (
          <>
            <rect
              data-graph-tail
              x={nx}
              y={CY - TAIL_HEIGHT / 2}
              width={Math.max(0, total - nx - 1)}
              height={TAIL_HEIGHT}
              rx={TAIL_HEIGHT / 2}
              fill={`url(#graph-tail-${node.color % 10})`}
            />
            <rect
              x={nx + 0.5}
              y={CY - TAIL_HEIGHT / 2 + 0.5}
              width={Math.max(0, total - nx - 2)}
              height={TAIL_HEIGHT - 1}
              rx={(TAIL_HEIGHT - 1) / 2}
              fill="none"
              stroke={`url(#graph-tail-edge-${node.color % 10})`}
              strokeWidth={1}
            />
          </>
        )}
        {hasRefs && (
          <line
            x1={0}
            y1={CY}
            x2={nx}
            y2={CY}
            stroke={laneColor(node.color)}
            strokeOpacity={0.45}
            strokeWidth={1}
          />
        )}
        {passing.map((p) => (
          <line
            key={`p${p.lane}`}
            x1={x(p.lane)}
            y1={0}
            x2={x(p.lane)}
            y2={ROW_HEIGHT}
            stroke={laneColor(p.color)}
            strokeWidth={2}
          />
        ))}
        {node.closing.map((c) => (
          <path
            key={`c${c.lane}`}
            d={`M ${x(c.lane)} 0 C ${x(c.lane)} ${CY}, ${nx} ${CY * 0.4}, ${nx} ${CY}`}
            stroke={laneColor(c.color)}
            strokeWidth={2}
            fill="none"
          />
        ))}
        {node.merges.map((m) => (
          <path
            key={`m${m.lane}`}
            d={`M ${nx} ${CY} C ${x(m.lane)} ${CY * 1.6}, ${x(m.lane)} ${CY}, ${x(m.lane)} ${ROW_HEIGHT}`}
            stroke={laneColor(m.color)}
            strokeWidth={2}
            fill="none"
          />
        ))}
        {node.hasIncoming && (
          <line x1={nx} y1={0} x2={nx} y2={CY} stroke={laneColor(node.color)} strokeWidth={2} />
        )}
        {node.continues && (
          <line
            x1={nx}
            y1={CY}
            x2={nx}
            y2={ROW_HEIGHT}
            stroke={laneColor(node.color)}
            strokeWidth={2}
          />
        )}
        {node.isMerge && (
          <circle
            cx={nx}
            cy={CY}
            r={NODE_RADIUS - 0.5}
            fill="hsl(var(--surface))"
            stroke={laneColor(node.color)}
            strokeWidth={2}
          />
        )}
      </svg>
      {!node.isMerge && (
        <span
          className="absolute overflow-hidden rounded-full"
          title={isStash ? 'Stash' : author.name}
          style={{
            left: nx - AVATAR_SIZE / 2,
            top: CY - AVATAR_SIZE / 2,
            width: AVATAR_SIZE,
            height: AVATAR_SIZE,
            boxShadow: `0 0 0 ${NODE_HALO}px hsl(var(--background)), 0 0 0 ${NODE_HALO + NODE_RING}px ${laneColor(node.color)}`,
            background: 'hsl(var(--surface))',
            outline: isStash ? `1.5px dashed ${laneColor(node.color)}` : undefined,
            outlineOffset: isStash ? -1.5 : undefined,
          }}
        >
          {isStash ? (
            <StashNode color={node.color} />
          ) : (
            <Avatar name={author.name} email={author.email} size={AVATAR_SIZE} />
          )}
        </span>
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

export function estimateChipWidth(group: RefGroup, head: boolean): number {
  const icons =
    (group.local ? 1 : 0) +
    (group.remote ? 1 : 0) +
    (group.tag ? 1 : 0) +
    (group.stash ? 1 : 0) +
    (head || group.detachedHead ? 1 : 0);
  return Math.round(group.label.length * CHAR_WIDTH + CHIP_PADDING + icons * CHIP_ICON);
}

function fitGroups(groups: RefGroup[], available: number, isHead: boolean): RefGroup[] {
  if (groups.length <= 1) return groups;
  const shown: RefGroup[] = [];
  let used = 0;
  for (let i = 0; i < groups.length; i += 1) {
    const width = estimateChipWidth(groups[i], isHead && shown.length === 0 && groups[i].local);
    const remainingAfter = groups.length - (i + 1);
    const reserve = remainingAfter > 0 ? OVERFLOW_BADGE_WIDTH : 0;
    if (shown.length > 0 && used + 4 + width + reserve > available) break;
    shown.push(groups[i]);
    used += (shown.length > 1 ? 4 : 0) + width;
  }
  return shown;
}

function RefCell({
  refs,
  isHead,
  color,
  width,
  worktrees,
  resettableBranches,
  onCheckoutRef,
  onRefMenu,
  onResetToRemote,
}: {
  refs: RefInfo[];
  isHead: boolean;
  color: number;
  width: number;
  worktrees?: ReadonlyMap<string, string>;
  resettableBranches?: ReadonlySet<string>;
  onCheckoutRef: (ref: RefInfo) => void;
  onRefMenu: (event: React.MouseEvent, ref: RefInfo) => void;
  onResetToRemote: (ref: RefInfo) => void;
}) {
  const groups = groupRefs(refs);
  let headMarked = false;
  const shown = fitGroups(groups, width - 8, isHead);
  const hidden = groups.slice(shown.length);
  return (
    <span className="-mr-2 flex h-full shrink-0 items-center gap-1" style={{ width }}>
      {shown.map((group) => {
        const head = (isHead && group.local && !headMarked) || group.detachedHead;
        if (head) headMarked = true;
        const worktree = group.local ? worktrees?.get(group.label) : undefined;
        const separated =
          group.remote && !group.local && (resettableBranches?.has(group.label) ?? false);
        return (
          <Badge
            key={group.primary.name}
            tone={
              group.stash
                ? 'neutral'
                : group.tag || group.detachedHead
                  ? 'primary'
                  : group.local
                    ? 'success'
                    : 'info'
            }
            className={cn(
              'min-w-0 shrink whitespace-nowrap',
              !group.tag &&
                !group.stash &&
                'cursor-pointer hover:z-20 hover:shrink-0 hover:!bg-surface-overlay hover:shadow-soft',
              group.stash && 'max-w-[11rem] cursor-pointer border-dashed hover:!bg-surface-overlay',
              head && 'border-success bg-success text-background shadow-soft hover:!bg-success',
            )}
            title={
              group.stash
                ? `${group.label}\nStash — click the row to see its files, right-click to apply, pop or drop`
                : group.tag || group.detachedHead
                  ? group.detachedHead
                    ? 'HEAD is detached at this commit'
                    : group.label
                  : separated
                    ? `${group.primary.shorthand} — double-click to reset ${group.label} to it, right-click for actions`
                    : `${group.label}${group.local ? ' · local' : ''}${group.remote ? ' · origin' : ''}${worktree ? ` · in worktree ${worktree}` : ''} — ${worktree ? 'double-click to switch to that worktree' : 'double-click to checkout'}, right-click for actions`
            }
            onDoubleClick={(e) => {
              if (group.tag || group.detachedHead || group.stash) return;
              e.stopPropagation();
              if (separated) onResetToRemote(group.primary);
              else onCheckoutRef(group.primary);
            }}
            onContextMenu={(e) => {
              if (group.detachedHead) return;
              e.preventDefault();
              e.stopPropagation();
              onRefMenu(e, group.primary);
            }}
          >
            {head && <Check className="size-2.5 shrink-0" />}
            {group.tag && <TagIcon className="size-2.5 shrink-0" />}
            {group.stash && <Archive className="size-2.5 shrink-0" />}
            <span className="truncate font-mono">{group.label}</span>
            {group.local && !worktree && <Monitor className="size-2.5 shrink-0" />}
            {worktree && <FolderTree className="size-2.5 shrink-0" />}
            {group.remote && <Cloud className="size-2.5 shrink-0" />}
          </Badge>
        );
      })}
      {hidden.length > 0 && (
        <Badge className="shrink-0" title={hidden.map((g) => g.label).join(', ')}>
          +{hidden.length}
        </Badge>
      )}
      {groups.length > 0 && (
        <span
          className="h-px min-w-1 flex-1"
          style={{ background: laneColor(color), opacity: 0.45 }}
        />
      )}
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
      title={names.join('\n')}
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
          className="absolute inset-0 translate-x-1 translate-y-0.5 rounded-full border border-primary/30 bg-primary/10"
        />
      )}
      {extra >= 1 && (
        <span
          aria-hidden
          className="absolute inset-0 translate-x-0.5 translate-y-px rounded-full border border-primary/30 bg-primary/10"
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
  gutterWidth: number;
  selected: boolean;
  laneWidth?: number;
  columns?: GraphColumns;
  showGutter?: boolean;
  showTail?: boolean;
  /** Reserve the trailing ↑ column so dates stay aligned while any commit is Unpushed. */
  showUnpushedSlot?: boolean;
  unpushed?: boolean;
  worktrees?: ReadonlyMap<string, string>;
  resettableBranches?: ReadonlySet<string>;
  onSelect: (oid: string, event: React.MouseEvent) => void;
  onContextMenu: (event: React.MouseEvent, commit: CommitInfo) => void;
  onCheckoutRef: (ref: RefInfo) => void;
  onRefMenu: (event: React.MouseEvent, ref: RefInfo, commit: CommitInfo) => void;
  onResetToRemote: (ref: RefInfo, commit: CommitInfo) => void;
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
  /** One-lane graph sizes date cells to content. */
  equalDateWidth?: boolean;
  /** Preview uses a tighter gutter gap after the single avatar. */
  gutterGap?: number;
  onReorderPointerDown?: (event: ReactPointerEvent, oid: string) => void;
}

export function CommitRow({
  commit,
  row,
  gutterWidth,
  selected,
  laneWidth = LANE_WIDTH,
  columns = DEFAULT_GRAPH_COLUMNS,
  showGutter = true,
  showTail = true,
  showUnpushedSlot = false,
  unpushed = false,
  worktrees,
  resettableBranches,
  onSelect,
  onContextMenu: onRowContextMenu,
  onCheckoutRef,
  onRefMenu,
  onResetToRemote,
  reorderMode = false,
  canReorder = false,
  reorderDragging = false,
  reorderInsertBefore = false,
  reorderInsertAfter = false,
  reorderSquashTarget = false,
  findDisabled = false,
  equalDateWidth = true,
  gutterGap = GUTTER_GAP,
  onReorderPointerDown,
}: Props) {
  const isMergeCommit = commit.parents.length > 1;
  const isStash = commit.refs.some((ref) => ref.kind === 'stash');
  const showDateCol = columns.date || reorderMode;
  const reorderLocked = reorderMode && !canReorder;
  const rowInactive = findDisabled || reorderLocked;
  const refCell = columns.refs ? (
    <RefCell
      refs={commit.refs}
      isHead={commit.isHead}
      color={row.node.color}
      width={REF_COL_WIDTH}
      worktrees={worktrees}
      resettableBranches={resettableBranches}
      onCheckoutRef={onCheckoutRef}
      onRefMenu={(e, ref) => onRefMenu(e, ref, commit)}
      onResetToRemote={(ref) => onResetToRemote(ref, commit)}
    />
  ) : null;
  return (
    <div
      role="row"
      aria-selected={selected}
      aria-disabled={rowInactive || undefined}
      data-graph-oid={commit.oid}
      className={cn(
        'relative flex h-8 select-none items-center gap-1.5 text-sm',
        GRAPH_ROW_INSET_CLASS,
        rowInactive ? 'cursor-default opacity-40' : 'cursor-pointer',
        reorderSquashTarget
          ? 'bg-primary/20'
          : selected
            ? 'bg-primary/10'
            : !rowInactive && 'hover:bg-surface-raised',
        commit.isHead && 'font-medium',
        reorderDragging && 'opacity-40',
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
          className="pointer-events-none absolute inset-x-2 top-0 z-10 h-0.5 -translate-y-1/2 rounded-full bg-primary"
        />
      )}
      {reorderInsertAfter && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-2 bottom-0 z-10 h-0.5 translate-y-1/2 rounded-full bg-primary"
        />
      )}
      {refCell}
      {showGutter && (
        <GraphGutter
          row={row}
          width={gutterWidth}
          laneWidth={laneWidth}
          author={commit.author}
          hasRefs={columns.refs && commit.refs.some((ref) => ref.kind !== 'tag')}
          isStash={isStash}
          showTail={showTail}
          gap={gutterGap}
        />
      )}
      {commit.isHead && commit.refs.length === 0 && <Badge tone="primary">HEAD</Badge>}
      {columns.message ? (
        <>
          {isMergeCommit && <GitMerge className="size-3.5 shrink-0 text-faint" />}
          <span
            className={cn(
              'flex min-w-0 flex-1 items-center gap-1.5',
              isMergeCommit && !selected && 'text-muted',
            )}
            title={commit.summary || undefined}
          >
            <span className="min-w-0 truncate">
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
          </span>
        </>
      ) : null}
      <CommitTags refs={commit.refs} onRefMenu={(e, ref) => onRefMenu(e, ref, commit)} />
      {unpushed ? (
        <Hint label={UNPUSHED_LABEL} side="bottom">
          <span
            role="img"
            aria-label={UNPUSHED_LABEL}
            className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
          >
            <ArrowUp className="size-2.5" strokeWidth={2.75} aria-hidden />
          </span>
        </Hint>
      ) : showUnpushedSlot ? (
        <span className="w-4 shrink-0" aria-hidden />
      ) : null}
      {columns.author && (
        <span
          className="shrink-0 truncate text-[11px] text-muted"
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
            'w-14 shrink-0 rounded px-1 font-mono text-[11px] text-faint hover:bg-surface-overlay hover:text-foreground active:bg-primary/15',
            columns.message ? 'text-right' : 'text-left',
          )}
          title="Copy full hash"
          onClick={(e) => {
            e.stopPropagation();
            void navigator.clipboard.writeText(commit.oid);
            toast.success('Commit hash copied');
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
                  className="inline-flex size-7 cursor-grab items-center justify-center rounded text-faint hover:bg-surface-overlay hover:text-foreground active:cursor-grabbing active:bg-primary/15"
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
                className="inline-flex size-7 items-center justify-center text-faint/40"
                aria-hidden
              >
                <BookKey className="size-3.5" />
              </span>
            )}
          </span>
        ) : (
          <RelativeTime
            time={commit.author.time}
            side="right"
            equalWidth={equalDateWidth}
            className="text-[11px] text-faint"
          />
        ))}
      {!columns.message && <span className="min-w-0 flex-1" />}
    </div>
  );
}
