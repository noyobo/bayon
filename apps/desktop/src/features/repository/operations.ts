import {
  type BranchInfo,
  commitsUpstreamNotHead,
  pickRemote,
  pushSetsUpstream,
  type RemoteInfo,
  upstreamTipOid,
} from '@bayon/core';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import type { ForcePushPicture } from '@/components/forcePushConfirm';
import { ipc, openExternal } from '@/core/ipc';
import { logger } from '@/core/logger';
import { notifyDeleted } from '@/shared/opFeedback';
import { notifyPushFailure } from '@/shared/pushFailure';
import { toastOutcome } from '@/shared/toastOutcome';
import { trashLabel } from '@/shared/utils';
import { useGraph } from '../graph/store';
import { ensureRepoProfile } from '../settings/profiles';
import { checkoutBranchWithChanges } from './branchSwitch';
import { fetchRemotes, fetchResultMessage } from './fetchRemotes';
import { serializeNetworkOperation } from './networkOperation';
import { useRepo } from './store';

/**
 * operations.ts - Unified repository operations module
 *
 * Centralizes Push, Pull, Fetch, Sync, View on remote, and Checkout operations.
 * All entry points (Toolbar, Palette, Menu, Graph, Sidebar) delegate to these.
 *
 * Key responsibilities:
 * - Remote selection policy (upstream-aware for push, first remote for pull/fetch)
 * - Profile stamping before push (ADR 0002)
 * - Forge reload after push
 * - State refresh coordination
 * - Error handling and user feedback
 * - Analytics logging
 */

export interface OperationContext {
  path: string;
  branches: BranchInfo[];
  remotes: RemoteInfo[];
  source: string; // For logger.click (e.g., 'toolbar-button', 'command-palette')
}

function branchUpstream(branches: BranchInfo[], branch: string | undefined): string | null {
  const name = branch ?? branches.find((item) => !item.isRemote && item.isHead)?.name;
  if (!name) return null;
  return branches.find((item) => !item.isRemote && item.name === name)?.upstream ?? null;
}

/** Upstream remote of `branch` (or HEAD), then origin, then the first remote. */
export function defaultRemoteName(
  branches: BranchInfo[],
  remotes: RemoteInfo[],
  branch?: string,
): string {
  return pickRemote(remotes, branchUpstream(branches, branch))?.name ?? 'origin';
}

export async function runRepositoryNetworkOperation<T>(
  path: string,
  label: string,
  operation: () => Promise<T>,
  notifyBusy = true,
): Promise<T | undefined> {
  return serializeNetworkOperation(
    path,
    label,
    async () => {
      const active = useRepo.getState().repo?.path === path;
      if (active) useRepo.getState().setBusy(label);
      try {
        return await operation();
      } finally {
        const state = useRepo.getState();
        if (state.repo?.path === path && state.busy === label) state.setBusy(null);
      }
    },
    (running) => {
      if (notifyBusy) toast.info(`${running} is already in progress`);
    },
  );
}

function forcePushPicture(branch: string, remote: string): ForcePushPicture {
  const branches = useRepo.getState().branches;
  const local = branches.find((item) => !item.isRemote && item.name === branch);
  const target = `${remote}/${branch}`;
  const dropped = commitsUpstreamNotHead(
    useGraph.getState().commits,
    local?.targetOid,
    upstreamTipOid(branches, target),
  );
  return {
    behind: local?.upstream === target ? (local.behind ?? 0) : dropped.length,
    dropped,
  };
}

/** Fetch the push remote and re-read commits a force push would drop. Null if fetch did not run. */
async function fetchForForcePush(
  path: string,
  remote: string,
  branch: string,
  source: string,
): Promise<ForcePushPicture | null> {
  const ran = await runRepositoryNetworkOperation(path, 'Fetch', async () => {
    void logger.click('fetch', source);
    await ipc.fetch(path, remote, true, true);
    if (useRepo.getState().repo?.path === path) {
      const remaining = useRepo.getState().fetchFailures.filter((name) => name !== remote);
      useRepo.getState().setFetchFailures(remaining);
    }
    await useRepo.getState().refresh();
    if (useRepo.getState().repo?.path === path) await useGraph.getState().reload(path);
    return true;
  });
  if (!ran) return null;
  return forcePushPicture(branch, remote);
}

/**
 * Push operation
 *
 * Pushes commits to the remote. Optionally pushes a specific branch.
 *
 * Flow:
 * 1. Explicit force push confirms first (Fetch refreshes the overwrite list)
 * 2. Ensure repo profile is assigned (ADR 0002)
 * 3. Select appropriate remote (upstream-aware)
 * 4. Execute push via IPC
 * 5. Refresh repo state
 * 6. Reload forge data (PRs, etc.)
 *
 * @param ctx Operation context
 * @param options Push options
 */
export async function pushOperation(
  ctx: OperationContext,
  options: {
    branch?: string;
    remote?: string;
    force?: boolean;
    tags?: boolean;
    label?: string;
  } = {},
): Promise<void> {
  const { path, branches, remotes, source } = ctx;
  const { branch, force = false, tags = false, label = 'Push' } = options;
  const remote = options.remote ?? defaultRemoteName(branches, remotes, branch);
  const targetBranch = branch ?? branches.find((item) => !item.isRemote && item.isHead)?.name;

  if (force) {
    if (!targetBranch) {
      toast.error(`${label} failed: HEAD is detached; cannot push`);
      return;
    }
    const { forcePushConfirmDialog } = await import('@/components/forcePushConfirm');
    const ok = await forcePushConfirmDialog({
      branch: targetBranch,
      remote,
      onFetch: () => fetchForForcePush(path, remote, targetBranch, source),
    });
    if (!ok) return;
  }

  await runRepositoryNetworkOperation(path, label, async () => {
    void logger.click(label.toLowerCase().replace(/\s+/g, '-'), source);
    await completePush({
      path,
      remote,
      force,
      tags,
      branch,
      source,
      label,
      branches,
    });
    if (useRepo.getState().repo?.path === path) {
      await useRepo.getState().refresh();
      void import('../forge/store').then(({ useForge }) => useForge.getState().load(true));
    }
  });
}

/** Profile, push, and the non-fast-forward dialog. Caller refreshes once. */
async function completePush(args: {
  path: string;
  remote: string;
  force: boolean;
  tags: boolean;
  branch: string | undefined;
  source: string;
  label: string;
  branches: BranchInfo[];
}): Promise<void> {
  const { path, remote, force, tags, branch, source, label, branches } = args;
  const tracked = branchUpstream(branches, branch);
  const setUpstream = pushSetsUpstream(tracked);
  await ensureRepoProfile(path);
  try {
    const result = await ipc.push(path, remote, force, tags, setUpstream, branch, source);
    toastOutcome(result, `${label} complete`);
  } catch (error) {
    const code = (error as { code?: string }).code;
    const targetBranch = branch ?? branches.find((b) => !b.isRemote && b.isHead)?.name;
    if (code !== 'non_fast_forward' || force || !targetBranch) {
      notifyPushFailure(error, remote, targetBranch);
      return;
    }
    const { pushRejectedDialog } = await import('@/components/pushRejected');
    const likelyRewrite = await ipc.divergedIsLocalRewrite(path, targetBranch);
    await pushRejectedDialog({
      branch: targetBranch,
      remote,
      likelyRewrite,
      onForce: async () => {
        const forced = await ipc.push(path, remote, true, tags, setUpstream, branch, source);
        toastOutcome(forced, 'Push (force) complete');
      },
      onRebase: async () => {
        const pulled = await ipc.pull(path, remote, true, true);
        toastOutcome(pulled, 'Pull (rebase) complete');
      },
    });
  }
}

type Outcome = { status?: string; message?: string };

/** Toast and refresh live inside the callback, so a busy lock is not a success. */
async function integrate(
  ctx: OperationContext,
  label: string,
  action: () => Promise<Outcome>,
): Promise<void> {
  const { path, source } = ctx;
  await runRepositoryNetworkOperation(path, label, async () => {
    void logger.click(label.toLowerCase().replace(/\s+/g, '-'), source);
    try {
      toastOutcome(await action(), `${label} done`);
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    }
    await useRepo.getState().refresh();
    if (useRepo.getState().repo?.path === path) await useGraph.getState().reload(path);
  });
}

/** Merge into the current branch. `noFf` false is a fast-forward, including update-from-default. */
export function mergeOperation(ctx: OperationContext, ref: string, noFf: boolean): Promise<void> {
  const label = noFf ? `Merge ${ref}` : `Fast-forward ${ref}`;
  return integrate(ctx, label, () => ipc.merge(ctx.path, ref, noFf));
}

export function rebaseOperation(ctx: OperationContext, ref: string): Promise<void> {
  return integrate(ctx, `Rebase onto ${ref}`, () => ipc.rebase(ctx.path, ref));
}

export function squashMergeOperation(ctx: OperationContext, ref: string): Promise<void> {
  return integrate(ctx, `Squash merge ${ref}`, () => ipc.squashMerge(ctx.path, ref));
}

/**
 * Pull operation
 *
 * Pulls commits from the remote and merges them into the current branch.
 *
 * Flow:
 * 1. Select remote
 * 2. Execute pull via IPC
 * 3. Refresh repo state
 * 4. Reload graph
 */
export async function pullOperation(
  ctx: OperationContext,
  options: { remote?: string; label?: string; rebase?: boolean } = {},
): Promise<void> {
  const { path, remotes, source } = ctx;
  const label = options.label ?? 'Pull';

  await runRepositoryNetworkOperation(path, label, async () => {
    void logger.click(label.toLowerCase().replace(/\s+/g, '-'), source);

    const remote = options.remote ?? defaultRemoteName(ctx.branches, remotes);

    try {
      const result = await ipc.pull(
        path,
        remote,
        options.rebase ?? false,
        options.remote !== undefined,
      );
      toastOutcome(result, `${label} complete`);
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
      throw error;
    }

    await useRepo.getState().refresh();
    await useGraph.getState().reload(path);
  });
}

/**
 * Fetch operation
 *
 * Fetches refs and objects from the remote without merging.
 *
 * Flow:
 * 1. Select remote
 * 2. Execute fetch via IPC
 * 3. Refresh repo state
 * 4. Reload graph
 */
export async function fetchOperation(
  ctx: OperationContext,
  options: {
    remote?: string;
    prune?: boolean;
    tags?: boolean;
    label?: string;
  } = {},
): Promise<void> {
  const { path, remotes, source } = ctx;
  const { prune = true, tags = true, label = 'Fetch' } = options;

  await runRepositoryNetworkOperation(path, label, async () => {
    void logger.click(label.toLowerCase().replace(/\s+/g, '-'), source);

    const remote = options.remote ?? defaultRemoteName(ctx.branches, remotes);

    try {
      await ipc.fetch(path, remote, tags, prune);
      if (useRepo.getState().repo?.path === path) {
        const remaining = useRepo.getState().fetchFailures.filter((name) => name !== remote);
        useRepo.getState().setFetchFailures(remaining);
      }
      toast.success(`${label} complete`);
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
      throw error;
    }

    await useRepo.getState().refresh();
    await useGraph.getState().reload(path);
  });
}

/** Fetch every configured remote, then refresh once. Continues after a dead remote. */
export async function fetchAllOperation(ctx: OperationContext): Promise<void> {
  const { path, remotes, source } = ctx;
  const label = 'Fetch from all remotes';
  if (remotes.length === 0) {
    toast.error('No remotes configured');
    return;
  }

  await runRepositoryNetworkOperation(path, label, async () => {
    void logger.click('fetch-all', source);
    try {
      const result = await fetchRemotes(
        remotes.map((remote) => remote.name),
        (name) => ipc.fetch(path, name, true, true),
      );
      if (useRepo.getState().repo?.path === path) {
        useRepo.getState().setFetchFailures(result.failed.map(({ name }) => name));
      }
      const message = fetchResultMessage(result);
      if (result.succeeded.length === 0) {
        toast.error(message);
        throw new Error(message);
      }
      if (result.failed.length > 0) toast.message(message);
      else toast.success(message);
    } finally {
      await useRepo.getState().refresh();
      if (useRepo.getState().repo?.path === path) await useGraph.getState().reload(path);
    }
  });
}

/** Pull the current branch, then push it. Stops if the pull hits conflicts. */
export async function syncOperation(ctx: OperationContext): Promise<void> {
  const { path, branches, remotes, source } = ctx;
  const label = 'Sync';
  const head = branches.find((b) => !b.isRemote && b.isHead);
  if (!head?.upstream) {
    toast.error('This branch has no upstream to sync');
    return;
  }
  const remote = defaultRemoteName(branches, remotes, head.name);

  await runRepositoryNetworkOperation(path, label, async () => {
    void logger.click('sync', source);
    let startedPush = false;
    try {
      const pulled = await ipc.pull(path, remote);
      if (pulled.status === 'conflicts') {
        toastOutcome(pulled, 'Sync stopped — resolve conflicts');
        return;
      }
      startedPush = true;
      await completePush({
        path,
        remote,
        force: false,
        tags: false,
        branch: head.name,
        source,
        label,
        branches,
      });
    } catch (error) {
      if (!startedPush) {
        toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
      }
      throw error;
    } finally {
      await useRepo.getState().refresh();
      if (useRepo.getState().repo?.path === path) await useGraph.getState().reload(path);
      void import('../forge/store').then(({ useForge }) => useForge.getState().load(true));
    }
  });
}

/**
 * View on remote operation
 *
 * Opens the repository in the browser on the remote forge (GitHub, GitLab, Bitbucket).
 * Uses pickForgeRemote to select the appropriate remote based on the HEAD branch's
 * upstream configuration.
 *
 * Flow:
 * 1. Check remotes exist
 * 2. Find HEAD branch and its upstream
 * 3. Select forge remote (upstream-aware)
 * 4. Build browse URL
 * 5. Open in external browser
 */
export async function viewOnRemoteOperation(ctx: OperationContext): Promise<void> {
  const { branches, remotes, source } = ctx;

  void logger.click('view-on-remote', source);

  const repo = useRepo.getState().repo;
  if (!repo) {
    toast.error('No repository loaded');
    return;
  }

  if (remotes.length === 0) {
    toast.error('No remotes configured');
    return;
  }

  const { buildBrowseUrl, pickForgeRemote } = await import('@bayon/core');

  // Find HEAD branch and its upstream
  const headBranch = branches.find((b) => b.isHead && !b.isRemote);
  const headUpstream = headBranch?.upstream ?? null;

  // Pick the appropriate remote (upstream-aware)
  const remote = pickForgeRemote(remotes, headUpstream);

  // Build URL
  const url = buildBrowseUrl(remote?.url ?? remotes[0].url, repo.headBranch);
  if (!url) {
    toast.error('Could not parse remote URL');
    return;
  }

  // Open in browser
  await openExternal(url);
}

/**
 * Checkout operation
 *
 * Checks out a branch, switching the working tree to that branch.
 * Wrapped in undo tracking. Respects ADR 0003 (switches worktree tab if applicable).
 *
 * Flow:
 * 1. Log action
 * 2. Execute checkout
 * 3. Toast outcome
 * 4. Refresh state
 */
export async function checkoutOperation(ctx: OperationContext, branch: string): Promise<void> {
  const { path, source } = ctx;

  void logger.click('checkout', source);

  try {
    const switched = await checkoutBranchWithChanges(path, branch);
    if (switched === false) return;
    toast.success(`Checked out ${branch}`);
  } catch (error) {
    toast.error(`Checkout failed: ${(error as { message?: string }).message ?? error}`);
    throw error;
  }

  await useRepo.getState().refresh();
  await useGraph.getState().reload(path);
}

export interface DiscardAllOperations {
  discardStagedAll: () => Promise<string[]>;
  discardAll: () => Promise<string[]>;
}

export async function performDiscardAll(
  hasStagedChanges: boolean,
  operations: DiscardAllOperations,
): Promise<string[]> {
  const remaining = new Set<string>();
  if (hasStagedChanges) {
    for (const file of await operations.discardStagedAll()) remaining.add(file);
  }
  for (const file of await operations.discardAll()) remaining.add(file);
  return [...remaining];
}

export async function discardAllChanges(path: string): Promise<void> {
  const files = useRepo.getState().status?.files ?? [];
  const before = files.length;
  try {
    // One trash call for staged and unstaged together. A conflict stays on the
    // unstaged restore (checkout the index) instead of resetting to HEAD.
    const remaining = await ipc.discardFiles(
      path,
      files.map((file) => ({
        file: file.path,
        staged: file.unstaged !== 'conflicted' && file.staged != null,
      })),
    );
    if (remaining.length > 0) {
      const submodules = useRepo.getState().submodules;
      const submoduleCount = remaining.filter((file) =>
        submodules.some((s) => s.path === file),
      ).length;
      const listed =
        remaining.slice(0, 3).join(', ') +
        (remaining.length > 3 ? ` +${remaining.length - 3} more` : '');
      toast.error(
        submoduleCount > 0
          ? `${remaining.length} change${remaining.length === 1 ? '' : 's'} could not be discarded (${listed}). Submodule changes must be discarded inside the submodule repository.`
          : `${remaining.length} change${remaining.length === 1 ? '' : 's'} could not be discarded: ${listed}`,
      );
      return;
    }
    if (before > 0) notifyDeleted(`Discarded ${before} change${before === 1 ? '' : 's'}`);
  } catch (error) {
    toast.error(`Discard all failed: ${(error as { message?: string }).message ?? error}`);
  } finally {
    await useRepo.getState().refreshStatus();
  }
}

export async function confirmDiscardAllChanges(path: string): Promise<void> {
  const count = useRepo.getState().status?.files.length ?? 0;
  if (count === 0) {
    toast.info('No changes to discard');
    return;
  }
  const ok = await confirmDialog({
    title: `Confirm discard all ${count} changed file${count === 1 ? '' : 's'}`,
    description: `Changes can be restored by retrieving them from the ${trashLabel()}.`,
    confirmLabel: 'Discard all changes',
    destructive: true,
  });
  if (!ok) return;
  await discardAllChanges(path);
}
