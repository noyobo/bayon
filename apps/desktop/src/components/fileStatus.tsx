import { cn } from '@bayon/design-system';
import type { ReactNode } from 'react';

/** How a file's change status reads: the letter, its status color, the word. */
export type FileStatusMeta = { mark: string; tone: string; label: string };

/**
 * Single source for file-status color + letter across the app — the badge on a
 * file row, the change summary above a list, group headers. Status is state, so
 * the color is a fixed status token, never the accent (`--primary`). Amber
 * `warning` is the middle of the danger…info scale; see tokens / StatusBadge.
 *
 * Status-color legend (keep these meanings fixed so a color never means two
 * things in the same view):
 *   success (green) — added / new
 *   danger  (red)   — deleted / conflicted
 *   warning (amber) — modified
 *   info    (blue)  — renamed / typechange
 * Diff bodies reuse success/danger for added/removed lines. The conflict view is
 * the one deliberate exception: there info=Current side, success=Incoming side,
 * because those sides are the subject, not a file's status.
 */
export const FILE_STATUS_META: Record<string, FileStatusMeta> = {
  new: { mark: 'A', tone: 'text-success', label: 'added' },
  untracked: { mark: 'A', tone: 'text-success', label: 'added' },
  modified: { mark: 'M', tone: 'text-warning', label: 'modified' },
  deleted: { mark: 'D', tone: 'text-danger', label: 'deleted' },
  renamed: { mark: 'R', tone: 'text-info', label: 'renamed' },
  typechange: { mark: 'T', tone: 'text-info', label: 'typechange' },
  conflicted: { mark: '!', tone: 'text-danger', label: 'conflicted' },
};

export function fileStatusMeta(kind: string | null | undefined): FileStatusMeta | null {
  return kind ? (FILE_STATUS_META[kind] ?? null) : null;
}

/** Fixed order the tallies read in, matching the file-list sort intuition. */
const SUMMARY_ORDER = ['modified', 'new', 'deleted', 'renamed'] as const;

/**
 * "M 3  A 2  D 1" tallies over a file list. One component so the diff, range,
 * and inspector lists agree on order, letter, and color.
 */
export function ChangeSummary<T extends { status: string }>({
  files,
  empty = 'No changes',
}: {
  files: T[];
  empty?: ReactNode;
}) {
  if (files.length === 0) return <>{empty}</>;
  const parts = SUMMARY_ORDER.map((status) => ({
    status,
    count: files.filter((f) => f.status === status).length,
  })).filter((p) => p.count > 0);
  return (
    <span className="flex items-center gap-x-2.5 whitespace-nowrap">
      {parts.map(({ status, count }) => {
        const meta = FILE_STATUS_META[status];
        return (
          <span
            key={status}
            title={`${count} ${meta.label}`}
            aria-label={`${count} ${meta.label}`}
            className={cn('flex items-center gap-1 tabular-nums', meta.tone)}
          >
            <span className="font-mono">{meta.mark}</span>
            {count}
          </span>
        );
      })}
    </span>
  );
}
