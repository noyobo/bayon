import type { CommitFileInfo, CommitInfo } from '@bayon/core';
import { canUnstageFromCommit, operationBlocksRewrite, trackedWorkingTreeDirty } from '@bayon/core';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { showChanges } from '@/features/ui/workspaceNavigation';
import { basename } from '@/shared/utils';

export type UnstageFromCommitTarget = {
  repoPath: string;
  commit: CommitInfo;
  filePath: string;
  /** Absent on a directory row, which the gate then refuses. */
  status: CommitFileInfo['status'] | undefined;
  /** `upstream..HEAD` — the same set that gates Edit commit message. */
  unpushed: boolean;
};

export type UnstageFromCommitGate = { ok: true } | { ok: false; reason: string };

/** Every rewrite in the app shares these guards; the tip check is ours. */
export function unstageFromCommitGate(target: UnstageFromCommitTarget): UnstageFromCommitGate {
  const { repo, status } = useRepo.getState();
  return canUnstageFromCommit({
    isHead: target.commit.isHead,
    unpushed: target.unpushed,
    parentCount: target.commit.parents.length,
    status: target.status ?? '',
    trackedDirty: trackedWorkingTreeDirty(status?.files ?? []),
    operationInProgress: operationBlocksRewrite(repo?.state),
  });
}

/**
 * Rewrite the tip without one file and leave that file's change unstaged.
 * Resolves to false when the user cancels or the engine refuses.
 */
export async function unstageFileFromCommit(target: UnstageFromCommitTarget): Promise<boolean> {
  const { repoPath, commit, filePath } = target;
  const name = basename(filePath);
  const ok = await confirmDialog({
    title: 'Take this file out of the commit?',
    description:
      'The commit is rewritten without it and its changes go back to Changes, unstaged. The commit hash changes, so anything that already quotes it needs the new one.',
    path: filePath,
    confirmLabel: 'Take out of commit',
    destructive: true,
  });
  if (!ok) return false;
  try {
    const newOid = await ipc.unstageFileFromCommit(repoPath, commit.oid, filePath);
    await useRepo.getState().refresh();
    if (repoPath) await useGraph.getState().reload(repoPath);
    // The commit pane is keyed on the old oid, which no longer exists.
    showChanges();
    toast.success(`Took ${name} out of ${commit.shortOid}`, {
      description: `Its changes are in Changes, unstaged. New hash ${newOid.slice(0, 7)}.`,
    });
    return true;
  } catch (error) {
    void logger.error('unstage from commit failed', { message: String(error) });
    toast.error(
      `Could not take ${name} out of the commit: ${(error as { message?: string }).message ?? error}`,
    );
    return false;
  }
}
