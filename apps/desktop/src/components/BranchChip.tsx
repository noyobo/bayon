import { cn, DropdownMenu, DropdownMenuTrigger, Hint, Kbd } from '@angkorgit/design-system';
import { ChevronDown, GitBranch } from 'lucide-react';
import { SwitchBranchPanel } from '@/components/SwitchBranchPanel';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { modKey } from '@/shared/utils';

export function BranchChip() {
  const repo = useRepo((s) => s.repo);
  const open = useUi((s) => s.branchSwitcherOpen);
  const setOpen = useUi((s) => s.setBranchSwitcherOpen);

  if (!repo) return null;

  const branch = repo.isDetached
    ? `detached @ ${repo.headOid?.slice(0, 8) ?? '?'}`
    : repo.headBranch;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <Hint
        label={
          <span className="flex items-center gap-1">
            Switch branch <Kbd>{modKey()}</Kbd>
            <Kbd>B</Kbd>
          </span>
        }
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              'no-drag group flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs transition-colors hover:bg-surface-raised',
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
        </DropdownMenuTrigger>
      </Hint>
      <SwitchBranchPanel />
    </DropdownMenu>
  );
}
