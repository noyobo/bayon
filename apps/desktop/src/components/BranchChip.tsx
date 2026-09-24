import { cn, Hint } from '@bayon/design-system';
import { Popover, PopoverTrigger } from '@bayon/design-system/popover';
import { ChevronDown, GitBranch } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useRepo } from '@/features/repository/store';
import { whenIdle } from '@/shared/idle';

const SwitchBranchDropdown = lazy(() =>
  import('@/components/SwitchBranchPanel').then((m) => ({ default: m.SwitchBranchDropdown })),
);

export function BranchChip() {
  const repo = useRepo((s) => s.repo);
  const [open, setOpen] = useState(false);

  useEffect(() => whenIdle(() => void import('@/components/SwitchBranchPanel'), 800), []);

  if (!repo) return null;

  const branch = repo.isDetached
    ? `detached @ ${repo.headOid?.slice(0, 8) ?? '?'}`
    : repo.headBranch;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label="Switch branch">
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              'no-drag group flex h-8 shrink-0 items-center gap-1.5 rounded-shape px-2 text-xs transition-colors hover:bg-surface-raised',
              open && 'bg-surface-raised',
            )}
            aria-label="Switch branch"
            data-testid="title-bar-branch-chip"
          >
            <GitBranch className="size-3.5 shrink-0 text-muted group-hover:text-foreground" />
            <span className="max-w-44 select-none truncate font-mono text-foreground">
              {branch ?? '—'}
            </span>
            <ChevronDown className="size-3 shrink-0 text-faint" />
          </button>
        </PopoverTrigger>
      </Hint>
      {open ? (
        <Suspense fallback={null}>
          <SwitchBranchDropdown open={open} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </Popover>
  );
}
