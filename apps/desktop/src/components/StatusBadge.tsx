import { Badge } from '@angkorgit/design-system';

const MARK: Record<string, { mark: string; tone: 'success' | 'info' | 'danger' | 'primary' }> = {
  new: { mark: 'A', tone: 'success' },
  untracked: { mark: 'A', tone: 'success' },
  modified: { mark: 'M', tone: 'info' },
  deleted: { mark: 'D', tone: 'danger' },
  renamed: { mark: 'R', tone: 'primary' },
  conflicted: { mark: '!', tone: 'danger' },
};

/** Fixed circle for A / M / D / R / !. */
export function StatusBadge({ kind }: { kind: string | null | undefined }) {
  if (!kind) return null;
  const meta = MARK[kind];
  if (!meta) return null;
  return (
    <Badge
      tone={meta.tone}
      className="size-3.5 shrink-0 justify-center p-0 font-mono text-[10px] leading-none"
    >
      {meta.mark}
    </Badge>
  );
}
