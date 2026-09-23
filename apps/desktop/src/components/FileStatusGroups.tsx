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

/** Status sections under Group by change. Each header folds its rows; others stay put. */
export function FileStatusGroups<T>({
  groups,
  collapsed,
  onToggle,
  renderFile,
  pathOf,
  matchesSelection,
  headerClassName,
}: {
  groups: { status: FileChangeStatus; files: T[] }[];
  collapsed: ReadonlySet<FileChangeStatus>;
  onToggle: (status: FileChangeStatus) => void;
  renderFile: (file: T) => ReactNode;
  pathOf: (file: T) => string;
  matchesSelection: (file: T) => boolean;
  headerClassName?: string;
}) {
  return groups.map((group, index) => {
    const closed = collapsed.has(group.status);
    const label = FILE_STATUS_META[group.status].label;
    // Expanded rows already carry the selection plate. Only a folded section
    // needs the header to say which file is still selected.
    const selected = closed ? group.files.find(matchesSelection) : undefined;
    const selectedPath = selected ? pathOf(selected) : null;
    return (
      <div key={group.status} className={index > 0 ? 'mt-2' : undefined}>
        <StickyListHeader
          level="group"
          className={cn(headerClassName, selectedPath && 'bg-list-selected')}
        >
          <button
            type="button"
            aria-expanded={!closed}
            className="flex w-full min-w-0 items-center gap-1 bg-transparent p-0 text-left font-[inherit] text-[inherit] uppercase tracking-[inherit] outline-none focus-visible:ring-1 focus-visible:ring-focus-ring"
            onClick={() => onToggle(group.status)}
            onKeyDown={(e) => {
              // The file list treats Enter/Space as open or stage. Don't let that
              // fire when the key is folding this section.
              if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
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
