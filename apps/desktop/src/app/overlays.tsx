import { ConfirmHost } from '@/components/confirm';
import { DeleteBranchesHost } from '@/components/deleteBranchesDialog';
import { DeleteProgressHost } from '@/components/deleteProgressDialog';
import { DeleteResultHost } from '@/components/deleteResultDialog';
import { ForcePushHost } from '@/components/forcePushConfirm';
import { ManageStashesPanel } from '@/components/ManageStashesPanel';
import { ManageTagsPanel } from '@/components/ManageTagsPanel';
import { ManageWorktreesPanel } from '@/components/ManageWorktreesPanel';
import { MergedRemotesHost } from '@/components/mergedRemotesDialog';
import { PanelsDialog } from '@/components/PanelsDialog';
import { ProfilePromptHost } from '@/components/profilePrompt';
import { PushRejectedHost } from '@/components/pushRejected';
import { RecentReposDialog } from '@/components/RecentReposDialog';
import { SwitchBranchPanel } from '@/components/SwitchBranchPanel';
import { StaleLocalsHost } from '@/components/staleLocalsDialog';
import { BranchSwitchPromptHost } from '@/features/repository/branchSwitch';

/**
 * App-wide prompts and palettes. Every one renders nothing until asked, but statically
 * mounted they cost bundle parse plus a first-frame mount, so they live in their own
 * chunk that loads after the workspace is on screen.
 */
export function AppOverlays() {
  return (
    <>
      <ConfirmHost />
      <ForcePushHost />
      <PushRejectedHost />
      <ProfilePromptHost />
      <StaleLocalsHost />
      <MergedRemotesHost />
      <DeleteBranchesHost />
      <DeleteProgressHost />
      <DeleteResultHost />
      <RecentReposDialog />
      <BranchSwitchPromptHost />
      <SwitchBranchPanel />
      <ManageTagsPanel />
      <ManageStashesPanel />
      <ManageWorktreesPanel />
      <PanelsDialog />
    </>
  );
}
