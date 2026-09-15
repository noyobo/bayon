import type { BranchInfo, PullRequestInfo } from '@angkorgit/core';
import { forgeNoun, groupSwitchBranches, pullRequestCheckoutSpec } from '@angkorgit/core';
import {
  cn,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  SearchInput,
} from '@angkorgit/design-system';
import { Check, Cloud, FolderTree, GitBranchPlus, GitPullRequest } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { useUndo } from '@/features/history/store';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { RelativeTime } from './RelativeTime';

export function SwitchBranchPanel() {
  const repo = useRepo((s) => s.repo);
  const branches = useRepo((s) => s.branches);
  const worktrees = useRepo((s) => s.worktrees);
  const branchSwitcherOpen = useUi((s) => s.branchSwitcherOpen);
  const setBranchSwitcherOpen = useUi((s) => s.setBranchSwitcherOpen);
  const openDialog = useUi((s) => s.openDialog);
  const [query, setQuery] = useState('');
  const [recentNames, setRecentNames] = useState<string[]>([]);

  const forgeRepoPath = useForge((s) => s.repoPath);
  const forgeRemote = useForge((s) => s.remote);
  const forgeRemoteName = useForge((s) => s.remoteName);
  const forgeAccount = useForge((s) => s.hasAccount);
  const forgePrs = useForge((s) => s.prs);
  const showPullRequests = useSettings((s) => s.showPullRequests);
  const showPrs = Boolean(forgeRemote && showPullRequests && forgeRepoPath === repo?.path);

  useEffect(() => {
    if (!branchSwitcherOpen) {
      setQuery('');
      setRecentNames([]);
      return;
    }
    setQuery('');
    const path = repo?.path;
    if (!path) return;
    void ipc
      .recentBranches(path, 3)
      .then(setRecentNames)
      .catch(() => setRecentNames([]));
  }, [branchSwitcherOpen, repo?.path]);

  const heldBy = new Map<string, (typeof worktrees)[number]>();
  for (const wt of worktrees) if (wt.branch && !wt.isCurrent) heldBy.set(wt.branch, wt);

  const groups = groupSwitchBranches(branches, recentNames, repo?.headBranch ?? null);
  const q = query.trim().toLowerCase();
  const match = (name: string) => !q || name.toLowerCase().includes(q);
  const recent = groups.recent.filter((b) => match(b.name));
  const locals = groups.locals.filter((b) => match(b.name));
  const remotesList = groups.remotes.filter((b) => match(b.name));
  const prs = showPrs
    ? forgePrs.filter(
        (pr) =>
          !q ||
          pr.title.toLowerCase().includes(q) ||
          pr.sourceBranch.toLowerCase().includes(q) ||
          `#${pr.number}`.includes(q),
      )
    : [];

  const close = () => setBranchSwitcherOpen(false);

  const run = async (label: string, op: () => Promise<unknown>) => {
    if (!repo) return;
    try {
      const result = await useUndo.getState().tracked({
        path: repo.path,
        kind: 'checkout',
        label,
        action: op,
      });
      toastOutcome(result as { status?: string; message?: string } | undefined, `${label} done`);
      await useRepo.getState().refresh();
      await useGraph.getState().reload(repo.path);
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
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
      close();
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
      close();
      return;
    }
    const path = repo.path;
    close();
    void run(`Checkout ${name}`, () => ipc.checkout(path, name));
  };

  const checkoutRemote = (branch: BranchInfo) => {
    if (!repo) return;
    close();
    void run(`Checkout ${branch.name}`, () => ipc.checkout(repo.path, branch.name));
  };

  const checkoutPullRequest = (pr: PullRequestInfo) => {
    if (!repo) return;
    const spec = forgeRemote ? pullRequestCheckoutSpec(forgeRemote.kind, pr) : null;
    if (!spec) {
      toast.error(
        `This ${forgeNoun(forgeRemote?.kind)} cannot be checked out from AngKorGit — open it in the browser instead.`,
      );
      return;
    }
    close();
    void run(`Checkout #${pr.number}`, () =>
      ipc.prCheckout(
        repo.path,
        forgeRemoteName ?? 'origin',
        spec.sourceRef,
        spec.localBranch,
        spec.track,
      ),
    );
  };

  const noMatches =
    q !== '' &&
    recent.length === 0 &&
    locals.length === 0 &&
    remotesList.length === 0 &&
    prs.length === 0;

  const renderLocal = (branch: BranchInfo) => {
    const held = heldBy.get(branch.name);
    return (
      <DropdownMenuItem key={branch.name} onClick={() => pickLocal(branch.name)}>
        <Check className={cn('size-3.5 shrink-0', !branch.isHead && 'invisible')} />
        <span className="min-w-0 flex-1 truncate font-mono">{branch.name}</span>
        {held && (
          <FolderTree
            className="size-3 shrink-0 text-primary"
            aria-label={`Checked out in worktree ${held.name}`}
          />
        )}
        {branch.targetTime > 0 && (
          <RelativeTime
            time={branch.targetTime}
            className="shrink-0 text-[10px] tabular-nums text-faint"
          />
        )}
      </DropdownMenuItem>
    );
  };

  return (
    <DropdownMenuContent
      align="start"
      side="bottom"
      compact
      className="flex w-80 max-h-none flex-col overflow-hidden overflow-y-hidden p-0"
      data-branch-switcher-open={branchSwitcherOpen || undefined}
      onCloseAutoFocus={(event) => event.preventDefault()}
    >
      <div
        className="border-b border-border p-2"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter' && e.key !== 'Tab') {
            e.stopPropagation();
          }
        }}
      >
        <SearchInput
          autoFocus
          value={query}
          onChange={setQuery}
          placeholder="Filter branches…"
          aria-label="Filter branches"
          onClose={close}
        />
      </div>

      <div className="max-h-72 overflow-y-auto py-1">
        {noMatches ? (
          <div className="px-3 py-6 text-center text-xs text-faint">
            No branches match “{query.trim()}”.
          </div>
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide">
                  Recent
                </DropdownMenuLabel>
                {recent.map(renderLocal)}
              </>
            )}

            <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide">
              Local branches
            </DropdownMenuLabel>
            {locals.length === 0 ? (
              <div className="px-3 py-2 text-xs text-faint">No local branches</div>
            ) : (
              locals.map(renderLocal)
            )}

            {remotesList.length > 0 && (
              <>
                <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide">
                  Remotes
                </DropdownMenuLabel>
                {remotesList.map((branch) => (
                  <DropdownMenuItem
                    key={`remote:${branch.name}`}
                    onClick={() => checkoutRemote(branch)}
                  >
                    <Cloud className="size-3.5 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate font-mono">{branch.name}</span>
                    {branch.targetTime > 0 && (
                      <RelativeTime
                        time={branch.targetTime}
                        className="shrink-0 text-[10px] tabular-nums text-faint"
                      />
                    )}
                  </DropdownMenuItem>
                ))}
              </>
            )}

            {showPrs && forgeAccount && prs.length > 0 && (
              <>
                <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wide">
                  {forgeNoun(forgeRemote?.kind, { plural: true, capitalize: true })}
                </DropdownMenuLabel>
                {prs.map((pr) => (
                  <DropdownMenuItem
                    key={`pr:${pr.number}`}
                    onClick={() => checkoutPullRequest(pr)}
                  >
                    <GitPullRequest className="size-3.5 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-faint">#{pr.number}</span> {pr.title}
                    </span>
                  </DropdownMenuItem>
                ))}
              </>
            )}
          </>
        )}
      </div>

      <DropdownMenuSeparator className="my-0" />
      <div className="p-1">
        <DropdownMenuItem
          onClick={() => {
            close();
            openDialog('createBranch');
          }}
        >
          <GitBranchPlus />
          Create branch…
        </DropdownMenuItem>
      </div>
    </DropdownMenuContent>
  );
}
