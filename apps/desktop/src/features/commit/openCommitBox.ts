import { joinCommitMessage } from '@bayon/core';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { ipc } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { useCommitDraft } from './store';

/**
 * Focus the inline Working Copy commit box when it is visible; otherwise open the
 * Commit box dialog (Appearance → Commit box off).
 */
export function focusOrOpenCommitBox(): void {
  useCommitDraft.getState().setReword(null);
  if (useSettings.getState().showCommitBox) {
    useUi.getState().focusCommitSummary();
    return;
  }
  useUi.getState().openDialog('commitBox');
}

/** Open the commit surface for a normal / amend / empty commit. Never expands inline when the box is hidden. */
export function openCommitBox(opts?: { amend?: boolean }): void {
  const path = useRepo.getState().repo?.path ?? '';
  if (!path) return;
  useCommitDraft.getState().setReword(null);
  useCommitDraft.getState().setAmend(path, !!opts?.amend);
  if (useSettings.getState().showCommitBox) {
    useUi.getState().focusCommitSummary();
    return;
  }
  useUi.getState().openDialog('commitBox');
}

/** Open the Commit box dialog to edit an unpushed commit's message (reword). */
export function openRewordCommitBox(oid: string, message: string): void {
  const path = useRepo.getState().repo?.path ?? '';
  if (!path) return;
  useCommitDraft.getState().setReword({ path, oid, message });
  useUi.getState().openDialog('commitBox');
}

const MERGE_UNDO_WARNING =
  'Undoing a merge commit will apply the changes from the merge into your working directory, and committing again will create an entirely new commit. This means you will lose the merge commit and, as a result, commits from the merged branch could disappear from this branch.';

/** Desktop: warn when the tree is dirty, or always when undoing a merge tip. */
function undoCommitWarning(dirty: boolean, isMergeCommit: boolean): string | null {
  if (isMergeCommit && dirty) {
    return `You have changes in progress. Undoing the merge commit might result in some of these changes being lost.\n\n${MERGE_UNDO_WARNING}\n\nDo you want to continue anyway?`;
  }
  if (isMergeCommit) {
    return `${MERGE_UNDO_WARNING}\n\nDo you want to continue anyway?`;
  }
  if (dirty) {
    return 'You have changes in progress. Undoing the commit might result in some of these changes being lost. Do you want to continue anyway?';
  }
  return null;
}

/**
 * Mixed-reset the tip after Desktop's WarnLocalChangesBeforeUndo when needed,
 * then restore its message into the draft.
 */
export async function undoLastLocalCommit(args: {
  path: string;
  parentOid: string;
  summary: string;
  body: string;
  isMergeCommit?: boolean;
}): Promise<boolean> {
  const { path, parentOid, summary, body, isMergeCommit = false } = args;
  const dirty = (useRepo.getState().status?.files.length ?? 0) > 0;
  const warning = undoCommitWarning(dirty, isMergeCommit);
  if (warning) {
    const ok = await confirmDialog({
      title: 'Undo commit',
      description: warning,
      confirmLabel: 'Continue',
      destructive: true,
    });
    if (!ok) return false;
  }
  try {
    await ipc.reset(path, parentOid, 'mixed');
    useCommitDraft.getState().setDraft(path, joinCommitMessage(summary, body));
    useCommitDraft.getState().setAmend(path, false);
    toast.success('Undid last commit');
    await useRepo.getState().refreshStatus();
    await useGraph.getState().reload(path);
    // Restore message into the draft; only nudge focus when the inline box is on.
    // Do not open the Commit box dialog — Desktop keeps the form in Changes, not a modal.
    if (useSettings.getState().showCommitBox) {
      useUi.getState().focusCommitSummary();
    }
    return true;
  } catch (error) {
    toast.error(`Undo failed: ${(error as { message?: string }).message ?? error}`);
    return false;
  }
}
