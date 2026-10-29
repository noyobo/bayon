import type { BranchInfo, EligibleBranch } from '@bayon/core';
import {
  DELETE_FAILURE_REASON,
  deleteFailure,
  eligibleLocals,
  remoteDeleteTarget,
} from '@bayon/core';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { pickDeleteBranches } from '@/components/deleteBranchesDialog';
import { ipc } from '@/core/ipc';
import { ensureRepoProfile } from '@/features/settings/profiles';
import { timeAgo } from '@/shared/utils';
import {
  type DeleteSkipRow,
  deleteSkipRow,
  reportDeleteOutcome,
  runDeleteBatch,
} from './deleteReport';
import { runRepositoryNetworkOperation } from './operations';
import { useRepo } from './store';

export function isNotFullyMergedError(error: unknown): boolean {
  return deleteFailure(error).kind === 'not_fully_merged';
}

function errMessage(error: unknown): string {
  return (error as { message?: string }).message ?? String(error);
}

async function deleteOneLocal(path: string, name: string, force: boolean): Promise<void> {
  await ipc.deleteBranch(path, name, false, force);
}

/** Name + last tip change for force-delete confirm rows. */
export function unmergedConfirmRows(
  names: string[],
  branches: Array<{ name: string; isRemote: boolean; targetTime: number }>,
  now = Date.now() / 1000,
): { name: string; meta?: string }[] {
  const timeOf = Object.fromEntries(
    branches.filter((branch) => !branch.isRemote).map((branch) => [branch.name, branch.targetTime]),
  );
  return names.map((name) => {
    const time = timeOf[name];
    return {
      name,
      meta: time && time > 0 ? timeAgo(time, now) : undefined,
    };
  });
}

async function confirmForceDeleteUnmerged(names: string[]): Promise<boolean> {
  if (names.length === 0) return false;
  const list = unmergedConfirmRows(names, useRepo.getState().branches);
  return confirmDialog({
    title:
      names.length === 1
        ? 'Force delete this unmerged branch?'
        : `Force delete ${names.length} unmerged branches?`,
    description: 'Not fully merged into HEAD. Force delete only if you are sure.',
    list,
    confirmLabel: names.length === 1 ? 'Force delete' : `Force delete ${names.length}`,
    destructive: true,
  });
}

/** Force-delete after confirm. Cancel returns those names as skipped (kept). */
async function forceDeleteUnmergedIfConfirmed(
  path: string,
  unmerged: string[],
): Promise<{ deleted: string[]; skipped: DeleteSkipRow[] }> {
  if (unmerged.length === 0) return { deleted: [], skipped: [] };
  if (!(await confirmForceDeleteUnmerged(unmerged))) {
    return {
      deleted: [],
      skipped: unmerged.map((name) => ({
        name,
        reason: DELETE_FAILURE_REASON.not_fully_merged,
      })),
    };
  }
  const pass = await runDeleteBatch(
    unmerged,
    {
      title: `Force deleting ${unmerged.length} branches`,
      description: 'Not fully merged into HEAD. Their commits stay reachable in the reflog.',
    },
    (name) => deleteOneLocal(path, name, true),
  );
  return {
    deleted: pass.deleted,
    skipped: pass.failed.map((row) => deleteSkipRow(row.name, row.error)),
  };
}

/** Soft-delete locals; unmerged branches get one force-delete confirm. */
export async function deleteLocals(path: string, names: string[]): Promise<void> {
  const pass = await runDeleteBatch(
    names,
    {
      title: 'Deleting local branches',
      description: 'Removing the selected local branches.',
    },
    (name) => deleteOneLocal(path, name, false),
  );
  const unmerged = pass.failed
    .filter((row) => isNotFullyMergedError(row.error))
    .map((row) => row.name);
  const skipped = pass.failed
    .filter((row) => !isNotFullyMergedError(row.error))
    .map((row) => deleteSkipRow(row.name, row.error));
  const forced = await forceDeleteUnmergedIfConfirmed(path, unmerged);
  await reportDeleteOutcome([...pass.deleted, ...forced.deleted], [...skipped, ...forced.skipped]);
}

async function deleteLocalsAndRemotes(
  path: string,
  names: string[],
  branches: BranchInfo[],
  firstRemote: string | undefined,
): Promise<void> {
  await ensureRepoProfile(path);
  const byName = Object.fromEntries(branches.filter((b) => !b.isRemote).map((b) => [b.name, b]));
  const skipped: DeleteSkipRow[] = [];
  const targets = new Map<string, { remote: string; remoteName: string }>();
  for (const name of names) {
    const target = remoteDeleteTarget(name, byName[name]?.upstream ?? null, firstRemote);
    if (target) targets.set(name, target);
    else skipped.push({ name, reason: DELETE_FAILURE_REASON.no_remote });
  }
  const candidates = names.filter((name) => targets.has(name));

  const outcome = await runRepositoryNetworkOperation(path, 'Delete branches', async () => {
    const pass = await runDeleteBatch(
      candidates,
      {
        title: 'Deleting branches',
        description: 'Removing each local branch and its counterpart on the remote.',
      },
      async (name) => {
        const target = targets.get(name);
        if (!target) return;
        const exists = await ipc.remoteHasRef(
          path,
          target.remote,
          `refs/heads/${target.remoteName}`,
        );
        if (!exists) {
          await deleteOneLocal(path, name, false);
          return;
        }
        await ipc.deleteBranchLocalAndRemote(path, name, target.remote, target.remoteName);
      },
    );
    const unmerged = pass.failed
      .filter((row) => isNotFullyMergedError(row.error))
      .map((row) => row.name);
    const passSkipped = pass.failed
      .filter((row) => !isNotFullyMergedError(row.error))
      .map((row) => deleteSkipRow(row.name, row.error));
    const forced = await forceDeleteUnmergedIfConfirmed(path, unmerged);
    return {
      deleted: [...pass.deleted, ...forced.deleted],
      skipped: [...skipped, ...passSkipped, ...forced.skipped],
    };
  });
  if (!outcome) return;
  await reportDeleteOutcome(outcome.deleted, outcome.skipped);
}

export async function openDeleteBranches(refresh: () => Promise<void>): Promise<void> {
  const { repo, branches, worktrees, remotes } = useRepo.getState();
  if (!repo) return;
  const heldBy = Object.fromEntries(
    worktrees
      .filter((wt) => wt.branch && !wt.isCurrent)
      .map((wt) => [wt.branch as string, wt.name]),
  );
  const rows: EligibleBranch[] = eligibleLocals('age', { locals: branches, heldBy });
  const choice = await pickDeleteBranches(rows, remotes.length > 0);
  if (!choice?.names.length) return;
  try {
    if (choice.remote) {
      await deleteLocalsAndRemotes(repo.path, choice.names, branches, remotes[0]?.name);
    } else {
      await deleteLocals(repo.path, choice.names);
    }
  } catch (error) {
    toast.error(`Delete failed: ${errMessage(error)}`);
  }
  await refresh();
}
