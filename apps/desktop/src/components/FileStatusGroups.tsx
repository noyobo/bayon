import type { FileChangeStatus } from '@bayon/core';
import { cn } from '@bayon/design-system';
import { ChevronRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { FilePathLabel, PathTip } from '@/components/FilePathLabel';
import { FILE_STATUS_META } from '@/components/fileStatus';
import { StickyListHeader } from '@/components/StickyListHeader';

export function useChangeGroupCollapse() {
  const [collapsed, setCollapsed] = useState<Set<FileChangeStatus>>(() => new Set());
  const toggleGroup = (status: FileChangeStatus) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  };
  return { collapsed, toggleGroup };
}

export type GroupOutlineCursor<K extends string> =
  | { kind: 'group'; status: FileChangeStatus }
  | { kind: 'file'; key: K };

type GroupOutlineRow<K extends string> =
  | { kind: 'group'; status: FileChangeStatus; expanded: boolean }
  | { kind: 'file'; key: K; status: FileChangeStatus };

export type GroupKeyResult<K extends string> =
  | { op: 'move'; cursor: GroupOutlineCursor<K>; further: boolean }
  | { op: 'expand'; status: FileChangeStatus }
  | { op: 'collapse'; status: FileChangeStatus }
  | { op: 'primary'; status: FileChangeStatus; toggleOnly: boolean }
  | { op: 'eat' }
  | { op: 'pass' };

/** Headers plus the files of expanded sections, in list order. */
export function groupOutlineRows<T, K extends string>(
  groups: readonly { status: FileChangeStatus; files: readonly T[] }[],
  collapsed: ReadonlySet<FileChangeStatus>,
  fileKey: (file: T) => K,
): GroupOutlineRow<K>[] {
  const rows: GroupOutlineRow<K>[] = [];
  for (const group of groups) {
    const expanded = !collapsed.has(group.status);
    rows.push({ kind: 'group', status: group.status, expanded });
    if (!expanded) continue;
    for (const file of group.files) {
      rows.push({ kind: 'file', key: fileKey(file), status: group.status });
    }
  }
  return rows;
}

/** Same outline as a folder tree, one level deep. Enter/Space on a header are `primary`. */
export function groupOutlineKey<K extends string>(
  rows: readonly GroupOutlineRow<K>[],
  cursor: GroupOutlineCursor<K> | null,
  key: string,
): GroupKeyResult<K> {
  const arrow =
    key === 'ArrowDown' || key === 'ArrowUp' || key === 'ArrowLeft' || key === 'ArrowRight';
  if (!arrow && key !== 'Enter' && key !== ' ') return { op: 'pass' };
  if (rows.length === 0) return { op: 'eat' };
  const index = !cursor
    ? -1
    : rows.findIndex((row) =>
        cursor.kind === 'group'
          ? row.kind === 'group' && row.status === cursor.status
          : row.kind === 'file' && row.key === cursor.key,
      );
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    const down = key === 'ArrowDown';
    const next = index < 0 ? (down ? 0 : rows.length - 1) : index + (down ? 1 : -1);
    const row = rows[next];
    if (!row) return { op: 'eat' };
    return {
      op: 'move',
      further: down ? next < rows.length - 1 : next > 0,
      cursor:
        row.kind === 'group'
          ? { kind: 'group', status: row.status }
          : { kind: 'file', key: row.key },
    };
  }
  const row = index >= 0 ? rows[index] : undefined;
  if (key === 'ArrowRight') {
    if (!row || row.kind !== 'group') return { op: 'eat' };
    if (!row.expanded) return { op: 'expand', status: row.status };
    const child = rows[index + 1];
    if (!child || child.kind !== 'file' || child.status !== row.status) return { op: 'eat' };
    return {
      op: 'move',
      further: index + 1 < rows.length - 1,
      cursor: { kind: 'file', key: child.key },
    };
  }
  if (key === 'ArrowLeft') {
    if (!row) return { op: 'eat' };
    if (row.kind === 'group') {
      return row.expanded ? { op: 'collapse', status: row.status } : { op: 'eat' };
    }
    const header = rows.findIndex((entry) => entry.kind === 'group' && entry.status === row.status);
    return {
      op: 'move',
      further: header > 0,
      cursor: { kind: 'group', status: row.status },
    };
  }
  if (!row || row.kind !== 'group') return { op: 'pass' };
  return { op: 'primary', status: row.status, toggleOnly: key === ' ' };
}

/** Status sections under Group by change. Each header folds its rows; others stay put. */
export function FileStatusGroups<T>({
  groups,
  collapsed,
  onToggle,
  onPrimary,
  renderFile,
  pathOf,
  matchesSelection,
  headerClassName,
  activeStatus = null,
}: {
  groups: { status: FileChangeStatus; files: T[] }[];
  collapsed: ReadonlySet<FileChangeStatus>;
  onToggle: (status: FileChangeStatus) => void;
  /** Enter/Space include or exclude the section. Absent callers keep those keys as fold. */
  onPrimary?: (status: FileChangeStatus) => void;
  renderFile: (file: T) => ReactNode;
  pathOf: (file: T) => string;
  matchesSelection: (file: T) => boolean;
  headerClassName?: string;
  /** Keyboard cursor on a header. The control frame, not the row wash. */
  activeStatus?: FileChangeStatus | null;
}) {
  return groups.map((group, index) => {
    const closed = collapsed.has(group.status);
    const label = FILE_STATUS_META[group.status].label;
    // Expanded rows already carry the selection plate. Only a folded section
    // needs the header to say which file is still selected.
    const active = activeStatus === group.status;
    const selected = closed ? group.files.find(matchesSelection) : undefined;
    const selectedPath = selected ? pathOf(selected) : null;
    return (
      <div key={group.status} className={index > 0 ? 'mt-2' : undefined}>
        <StickyListHeader
          level="group"
          className={cn(headerClassName, !active && selectedPath && 'bg-list-selected')}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-expanded={!closed}
            data-group-header
            data-group-status={group.status}
            data-selected-file-row={active || undefined}
            className="flex w-full min-w-0 items-center gap-1 bg-transparent p-0 text-left font-[inherit] text-[inherit] uppercase tracking-[inherit] outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-inset focus-visible:ring-focus-ring"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onToggle(group.status)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              // The file list treats Enter/Space as open or stage.
              e.stopPropagation();
              if (!onPrimary) return;
              e.preventDefault();
              onPrimary(group.status);
            }}
          >
            <ChevronRight
              aria-hidden
              className={cn('size-3 shrink-0 transition-transform', !closed && 'rotate-90')}
            />
            <span className="shrink-0">{label}</span>
            <span className="ml-1 shrink-0 font-normal normal-case tracking-normal text-faint">
              {group.files.length}
            </span>
            {selectedPath && (
              <PathTip path={selectedPath} kind={group.status} triggerClassName="min-w-0 flex-1">
                <FilePathLabel
                  path={selectedPath}
                  className="font-normal normal-case tracking-normal"
                />
              </PathTip>
            )}
          </button>
        </StickyListHeader>
        {!closed && group.files.map((file) => renderFile(file))}
      </div>
    );
  });
}
