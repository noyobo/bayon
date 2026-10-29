import { deletableMergedRemotes } from '@bayon/core';
import { toast } from 'sonner';
import { pickMergedRemotes } from '@/components/mergedRemotesDialog';
import { ipc } from '@/core/ipc';
import { deleteSkipRow, reportDeleteOutcome, runDeleteBatch } from './deleteReport';
import { runRepositoryNetworkOperation } from './operations';
import { useRepo } from './store';

function errMessage(error: unknown): string {
  return (error as { message?: string }).message ?? String(error);
}

export async function deleteMergedRemoteBranches(
  path: string,
  remote: string,
  refresh: () => Promise<void>,
): Promise<void> {
  const fetched = await runRepositoryNetworkOperation(path, 'Fetch and delete merged', async () => {
    try {
      await ipc.fetch(path, remote, true, true);
      return true;
    } catch (error) {
      toast.error(`Fetch failed: ${errMessage(error)}`);
      return false;
    }
  });
  if (!fetched) return;
  await refresh();

  let listed: { defaultBranch: string; names: string[] };
  try {
    listed = await ipc.mergedRemoteBranches(path, remote);
  } catch (error) {
    toast.error(`Could not list merged branches: ${errMessage(error)}`);
    return;
  }
  const head = useRepo.getState().branches.find((branch) => branch.isHead && !branch.isRemote);
  const names = deletableMergedRemotes(
    listed.names,
    remote,
    listed.defaultBranch,
    head?.upstream ?? null,
  );
  if (names.length === 0) {
    toast.success('No merged remote branches');
    return;
  }
  const picked = await pickMergedRemotes({
    remote,
    defaultBranch: listed.defaultBranch,
    names,
  });
  if (!picked?.length) return;

  // One call per branch: a refused delete must not swallow the rest, and each
  // row needs its own outcome for the progress and report dialogs.
  const outcome = await runRepositoryNetworkOperation(path, 'Delete merged remote branches', () =>
    runDeleteBatch(
      picked,
      {
        title: `Deleting ${picked.length} remote branches`,
        description: `Removing them from ${remote}. Each delete is a separate push.`,
      },
      (name) => ipc.deleteRemoteBranches(path, remote, [name]),
    ),
  );
  if (!outcome) return;
  await reportDeleteOutcome(
    outcome.deleted,
    outcome.failed.map((row) => deleteSkipRow(row.name, row.error)),
    outcome.deleted.length === 1
      ? `Deleted ${remote}/${outcome.deleted[0]}`
      : `Deleted ${outcome.deleted.length} branches from ${remote}`,
  );
  await refresh();
}
