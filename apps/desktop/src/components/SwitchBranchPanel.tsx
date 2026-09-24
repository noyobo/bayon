import type { BranchInfo, PullRequestInfo } from '@bayon/core';
import { forgeNoun, pullRequestCheckoutSpec } from '@bayon/core';
import { cn, InputClearButton, menuItemClass } from '@bayon/design-system';
import { PopoverContent } from '@bayon/design-system/popover';
import { Command } from 'cmdk';
import { Check, Cloud, FolderTree, GitBranch, GitPullRequest, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { checkoutBranchWithChanges } from '@/features/repository/branchSwitch';
import { runRepositoryNetworkOperation } from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { PaletteShell, paletteIconWellClass, paletteRowClass } from './PaletteShell';
import { RelativeTime } from './RelativeTime';
import { ScrollView } from './ScrollView';

function useSwitchBranchModel(open: boolean, onClose: () => void) {
  const repo = useRepo((s) => s.repo);
  const branches = useRepo((s) => s.branches);
  const worktrees = useRepo((s) => s.worktrees);
  const [query, setQuery] = useState('');

  const forgeRepoPath = useForge((s) => s.repoPath);
  const forgeRemote = useForge((s) => s.remote);
  const forgeRemoteName = useForge((s) => s.remoteName);
  const forgeAccount = useForge((s) => s.hasAccount);
  const forgePrs = useForge((s) => s.prs);
  const showPullRequests = useSettings((s) => s.showPullRequests);
  const showPrs = Boolean(forgeRemote && showPullRequests && forgeRepoPath === repo?.path);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const heldBy = new Map<string, (typeof worktrees)[number]>();
  for (const wt of worktrees) if (wt.branch && !wt.isCurrent) heldBy.set(wt.branch, wt);

  const q = query.trim().toLowerCase();
  const match = (name: string) => !q || name.toLowerCase().includes(q);
  const locals = branches
    .filter((b) => !b.isRemote && match(b.name))
    .sort((a, b) => Number(b.isHead) - Number(a.isHead) || a.name.localeCompare(b.name));
  const remotes = branches
    .filter((b) => b.isRemote && match(b.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const prs = showPrs
    ? forgePrs.filter(
        (pr) =>
          !q ||
          pr.title.toLowerCase().includes(q) ||
          pr.sourceBranch.toLowerCase().includes(q) ||
          `#${pr.number}`.includes(q),
      )
    : [];

  const run = async (label: string, op: () => Promise<unknown>) => {
    if (!repo) return;
    try {
      const result = await op();
      if (result === false) return;
      toastOutcome(result as { status?: string; message?: string } | undefined, `${label} done`);
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      await useRepo.getState().refresh();
      await useGraph.getState().reload(repo.path);
    }
  };

  const pickLocal = (name: string) => {
    if (!repo) return;
    const held = heldBy.get(name);
    if (held) {
      if (held.isMissing) {
        toast.error(`Worktree folder ${held.name} no longer exists`);
        return;
      }
      onClose();
      void useRepo
        .getState()
        .open(held.path)
        .catch((error) =>
          toast.error(
            `Could not open ${held.name}: ${(error as { message?: string }).message ?? error}`,
          ),
        );
      return;
    }
    if (name === repo.headBranch && !repo.isDetached) {
      onClose();
      return;
    }
    const path = repo.path;
    onClose();
    void run(`Checkout ${name}`, () => checkoutBranchWithChanges(path, name));
  };

  const checkoutRemote = (branch: BranchInfo) => {
    if (!repo) return;
    onClose();
    void run(`Checkout ${branch.name}`, () => checkoutBranchWithChanges(repo.path, branch.name));
  };

  const checkoutPullRequest = (pr: PullRequestInfo) => {
    if (!repo) return;
    const spec = forgeRemote ? pullRequestCheckoutSpec(forgeRemote.kind, pr) : null;
    if (!spec) {
      toast.error(
        `This ${forgeNoun(forgeRemote?.kind)} cannot be checked out from Bayon — open it in the browser instead.`,
      );
      return;
    }
    const held = heldBy.get(spec.localBranch);
    if (held) {
      onClose();
      void useRepo
        .getState()
        .open(held.path)
        .catch((error) =>
          toast.error(
            `Could not open ${held.name}: ${(error as { message?: string }).message ?? error}`,
          ),
        );
      return;
    }
    const path = repo.path;
    const label = `Checkout #${pr.number}`;
    onClose();
    void run(label, () =>
      checkoutBranchWithChanges(path, spec.localBranch, async () => {
        const ran = await runRepositoryNetworkOperation(path, label, async () => {
          await ipc.prCheckout(
            path,
            forgeRemoteName ?? 'origin',
            spec.sourceRef,
            spec.localBranch,
            spec.track,
          );
          return true;
        });
        if (!ran) throw new Error('Another network operation is already in progress');
      }),
    );
  };

  const noMatches = q !== '' && locals.length === 0 && remotes.length === 0 && prs.length === 0;

  return {
    query,
    setQuery,
    heldBy,
    locals,
    remotes,
    prs,
    showPrs,
    forgeAccount,
    forgeRemote,
    noMatches,
    pickLocal,
    checkoutRemote,
    checkoutPullRequest,
    onClose,
  };
}

function Time({ time }: { time: number }) {
  if (time <= 0) return null;
  return <RelativeTime time={time} className="shrink-0 text-[10px] tabular-nums text-faint" />;
}

/** Centered ⌘K / ⌘B / Go to Panel list. */
export function SwitchBranchPanel() {
  const open = useUi((s) => s.branchSwitcherOpen);
  const setOpen = useUi((s) => s.setBranchSwitcherOpen);
  const model = useSwitchBranchModel(open, () => setOpen(false));

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'n' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    }
    if (e.key === 'p' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
    }
  };

  return (
    <PaletteShell
      open={open}
      onOpenChange={setOpen}
      label="Switch branch"
      search={model.query}
      onSearchChange={model.setQuery}
      searchPlaceholder="Filter branches…"
      shouldFilter={false}
      headerIcon={<GitBranch />}
      dataAttribute="data-branch-switcher-open"
      onSearchKeyDown={handleSearchKeyDown}
    >
      {model.noMatches ? (
        <Command.Empty className="py-8 text-center text-sm text-faint">
          No branches match "{model.query.trim()}".
        </Command.Empty>
      ) : (
        <>
          {model.locals.map((branch) => {
            const held = model.heldBy.get(branch.name);
            return (
              <Command.Item
                key={`local:${branch.name}`}
                value={`local ${branch.name}`}
                onSelect={() => model.pickLocal(branch.name)}
                className={paletteRowClass}
              >
                <span className={paletteIconWellClass}>
                  <Check className={cn(!branch.isHead && 'invisible')} />
                </span>
                <span className="min-w-0 flex-1 select-none truncate font-mono">{branch.name}</span>
                {held && (
                  <FolderTree
                    className="size-3 shrink-0 text-primary"
                    aria-label={`Checked out in worktree ${held.name}`}
                  />
                )}
                <Time time={branch.targetTime} />
              </Command.Item>
            );
          })}
          {model.remotes.map((branch) => (
            <Command.Item
              key={`remote:${branch.name}`}
              value={`remote ${branch.name}`}
              onSelect={() => model.checkoutRemote(branch)}
              className={paletteRowClass}
            >
              <span className={paletteIconWellClass}>
                <Cloud />
              </span>
              <span className="min-w-0 flex-1 select-none truncate font-mono">{branch.name}</span>
              <Time time={branch.targetTime} />
            </Command.Item>
          ))}
          {model.showPrs &&
            model.forgeAccount &&
            model.prs.map((pr) => (
              <Command.Item
                key={`pr:${pr.number}`}
                value={`pr ${pr.number} ${pr.title} ${pr.sourceBranch}`}
                onSelect={() => model.checkoutPullRequest(pr)}
                className={paletteRowClass}
              >
                <span className={paletteIconWellClass}>
                  <GitPullRequest />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-faint">#{pr.number}</span> {pr.title}
                </span>
              </Command.Item>
            ))}
        </>
      )}
    </PaletteShell>
  );
}

/** Toolbar chip popover — only opened from the branch name. */
export function SwitchBranchDropdown({ open, onClose }: { open: boolean; onClose: () => void }) {
  const model = useSwitchBranchModel(open, onClose);

  return (
    <PopoverContent
      align="start"
      side="bottom"
      className="flex w-80 flex-col overflow-hidden p-0"
      data-title-bar-branch-menu={open || undefined}
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <Command shouldFilter={false} label="Switch branch" className="flex min-h-0 flex-col">
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Command.Input
              autoFocus
              value={model.query}
              onValueChange={model.setQuery}
              placeholder="Filter branches…"
              aria-label="Filter branches"
              className={cn(
                'h-7 w-full rounded-shape border border-field-border bg-field-bg pl-8 text-xs text-foreground shadow-raised outline-none placeholder:text-faint',
                model.query && 'pr-7',
              )}
            />
            {model.query ? (
              <InputClearButton
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                onClick={() => model.setQuery('')}
              />
            ) : null}
          </div>
        </div>
        <ScrollView topFlush className="max-h-72">
          <Command.List className="p-[var(--menu-pad)]">
            {model.noMatches ? (
              <div className="px-3 py-6 text-center text-xs text-faint">
                No branches match “{model.query.trim()}”.
              </div>
            ) : (
              <>
                {model.locals.map((branch) => {
                  const held = model.heldBy.get(branch.name);
                  return (
                    <Command.Item
                      key={branch.name}
                      value={`local ${branch.name}`}
                      onSelect={() => model.pickLocal(branch.name)}
                      className={menuItemClass}
                    >
                      <Check className={cn('shrink-0', !branch.isHead && 'invisible')} />
                      <span className="min-w-0 flex-1 truncate font-mono">{branch.name}</span>
                      {held && (
                        <FolderTree
                          className="shrink-0 text-primary"
                          aria-label={`Checked out in worktree ${held.name}`}
                        />
                      )}
                      <Time time={branch.targetTime} />
                    </Command.Item>
                  );
                })}
                {model.remotes.map((branch) => (
                  <Command.Item
                    key={`remote:${branch.name}`}
                    value={`remote ${branch.name}`}
                    onSelect={() => model.checkoutRemote(branch)}
                    className={menuItemClass}
                  >
                    <Cloud className="shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate font-mono">{branch.name}</span>
                    <Time time={branch.targetTime} />
                  </Command.Item>
                ))}
                {model.showPrs &&
                  model.forgeAccount &&
                  model.prs.map((pr) => (
                    <Command.Item
                      key={`pr:${pr.number}`}
                      value={`pr ${pr.number} ${pr.title} ${pr.sourceBranch}`}
                      onSelect={() => model.checkoutPullRequest(pr)}
                      className={menuItemClass}
                    >
                      <GitPullRequest className="shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="text-faint">#{pr.number}</span> {pr.title}
                      </span>
                    </Command.Item>
                  ))}
              </>
            )}
          </Command.List>
        </ScrollView>
      </Command>
    </PopoverContent>
  );
}
