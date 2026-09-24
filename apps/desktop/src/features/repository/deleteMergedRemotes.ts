import { deletableMergedRemotes } from '@bayon/core';
import { toast } from 'sonner';
import { pickMergedRemotes } from '@/components/mergedRemotesDialog';
import { ipc } from '@/core/ipc';
import { notifyDeleted } from '@/shared/opFeedback';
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
  try {
    const outcome = await runRepositoryNetworkOperation(path, 'Delete merged remote branches', () =>
      ipc.deleteRemoteBranches(path, remote, picked),
    );
    if (outcome) notifyDeleted(outcome.message);
  } catch (error) {
    toast.error(`Delete failed: ${errMessage(error)}`);
  }
  await refresh();
}
