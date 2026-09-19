import { CommandPalette } from '@/components/CommandPalette';
import { CommitBoxDialog } from '@/features/commit/CommitBoxDialog';
import { CreatePrDialog } from '@/features/forge/CreatePrDialog';
import { InteractiveRebaseDialog } from '@/features/graph/InteractiveRebaseDialog';
import { SquashCommitsDialog } from '@/features/graph/SquashCommitsDialog';
import { SettingsDialog } from '@/features/settings/SettingsDialog';
import { CreateWorktreeDialog } from '@/features/worktrees/CreateWorktreeDialog';
import { CloneDialog } from './CloneDialog';
import { RepoDialogs } from './RepoDialogs';

/**
 * The workspace's closed dialogs and the command palette. None of them paint until the
 * user asks, so they load in their own chunk once the panes are up — statically mounted
 * they were the largest single block of first-frame parse and mount work.
 */
export function RepoOverlays({ onRefresh }: { onRefresh: () => Promise<void> }) {
  return (
    <>
      <CommandPalette onRefresh={onRefresh} />
      <SettingsDialog />
      <RepoDialogs onDone={onRefresh} />
      <CommitBoxDialog />
      <CreatePrDialog />
      <CreateWorktreeDialog />
      <InteractiveRebaseDialog />
      <SquashCommitsDialog />
      <CloneDialog onCloned={() => void onRefresh()} />
    </>
  );
}
