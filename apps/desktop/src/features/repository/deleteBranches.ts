import type { BranchInfo, EligibleBranch } from '@bayon/core';
import { eligibleLocals, remoteDeleteTarget } from '@bayon/core';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { pickDeleteBranches } from '@/components/deleteBranchesDialog';
import { ipc } from '@/core/ipc';
import { useUndo } from '@/features/history/store';
import { ensureRepoProfile } from '@/features/settings/profiles';
import { notifyDeleted } from '@/shared/opFeedback';
import { timeAgo } from '@/shared/utils';
import { useRepo } from './store';

export function isNotFullyMergedError(error: unknown): boolean {
  const message = (error as { message?: string })?.message ?? String(error);
  return /not fully merged/i.test(message);
}

function errMessage(error: unknown): string {
  return (error as { message?: string }).message ?? String(error);
}

async function deleteOneLocal(
  path: string,
  name: string,
  oid: string | undefined,
  force: boolean,
): Promise<void> {
  await useUndo.getState().tracked({
    path,
    kind: 'branchDelete',
    label: `Delete branch ${name}`,
    extra: { branch: name, ...(oid ? { oid } : {}) },
    action: () => ipc.deleteBranch(path, name, false, force),
  });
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
  oidOf: Record<string, string>,
): Promise<{ deleted: string[]; skipped: { name: string; reason: string }[] }> {
  const deleted: string[] = [];
  const skipped: { name: string; reason: string }[] = [];
  if (unmerged.length === 0) return { deleted, skipped };
  if (!(await confirmForceDeleteUnmerged(unmerged))) {
    return {
      deleted,
      skipped: unmerged.map((name) => ({ name, reason: 'Not fully merged' })),
    };
  }
  for (const name of unmerged) {
    try {
      await deleteOneLocal(path, name, oidOf[name], true);
      deleted.push(name);
    } catch (error) {
      skipped.push({ name, reason: errMessage(error) });
    }
  }
  return { deleted, skipped };
}

function summarize(deleted: string[], skipped: { name: string; reason: string }[]) {
  if (deleted.length === 0 && skipped.length === 0) return;
  const skipNote = skipped.map((row) => `${row.name}: ${row.reason}`).join('\n');
  if (skipped.length === 0) {
    notifyDeleted(
      deleted.length === 1 ? `Deleted ${deleted[0]}` : `Deleted ${deleted.length} local branches`,
    );
    return;
  }
  const title = `Deleted ${deleted.length} · Skipped ${skipped.length}`;
  if (deleted.length > 0) notifyDeleted(title, { description: skipNote });
  else toast.info(title, { description: skipNote });
}

/** Soft-delete locals; unmerged branches get one force-delete confirm. */
export async function deleteLocals(
  path: string,
  names: string[],
  oidOf: Record<string, string>,
): Promise<void> {
  const deleted: string[] = [];
  const unmerged: string[] = [];
  const skipped: { name: string; reason: string }[] = [];

  for (const name of names) {
    try {
      await deleteOneLocal(path, name, oidOf[name], false);
      deleted.push(name);
    } catch (error) {
      if (isNotFullyMergedError(error)) unmerged.push(name);
      else skipped.push({ name, reason: errMessage(error) });
    }
  }

  const forced = await forceDeleteUnmergedIfConfirmed(path, unmerged, oidOf);
  deleted.push(...forced.deleted);
  skipped.push(...forced.skipped);
  summarize(deleted, skipped);
}

async function deleteLocalsAndRemotes(
  path: string,
  names: string[],
  branches: BranchInfo[],
  firstRemote: string | undefined,
  oidOf: Record<string, string>,
): Promise<void> {
  await ensureRepoProfile(path);
  const byName = Object.fromEntries(branches.filter((b) => !b.isRemote).map((b) => [b.name, b]));
  const deleted: string[] = [];
  const unmerged: string[] = [];
  const skipped: { name: string; reason: string }[] = [];
  for (const name of names) {
    const target = remoteDeleteTarget(name, byName[name]?.upstream ?? null, firstRemote);
    if (!target) {
      skipped.push({ name, reason: 'No remote' });
      continue;
    }
    let exists: boolean;
    try {
      exists = await ipc.remoteHasRef(path, target.remote, `refs/heads/${target.remoteName}`);
    } catch (error) {
      skipped.push({ name, reason: errMessage(error) });
      continue;
    }
    if (!exists) {
      try {
        await deleteOneLocal(path, name, oidOf[name], false);
        deleted.push(name);
      } catch (error) {
        if (isNotFullyMergedError(error)) unmerged.push(name);
        else skipped.push({ name, reason: errMessage(error) });
      }
      continue;
    }
    try {
      await ipc.deleteBranchLocalAndRemote(path, name, target.remote, target.remoteName);
      deleted.push(name);
    } catch (error) {
      skipped.push({ name, reason: errMessage(error) });
    }
  }

  const forced = await forceDeleteUnmergedIfConfirmed(path, unmerged, oidOf);
  deleted.push(...forced.deleted);
  skipped.push(...forced.skipped);
  summarize(deleted, skipped);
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
  const oidOf = Object.fromEntries(rows.map((row) => [row.name, row.oid]));
  try {
    if (choice.remote) {
      await deleteLocalsAndRemotes(repo.path, choice.names, branches, remotes[0]?.name, oidOf);
    } else {
      await deleteLocals(repo.path, choice.names, oidOf);
    }
  } catch (error) {
    toast.error(`Delete failed: ${errMessage(error)}`);
  }
  await refresh();
}
