import { joinCommitMessage } from '@bayon/core';
import { toast } from 'sonner';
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

/** Mixed-reset the tip, restore its message into the draft (Desktop Undo parity). */
export async function undoLastLocalCommit(args: {
  path: string;
  parentOid: string;
  summary: string;
  body: string;
}): Promise<boolean> {
  const { path, parentOid, summary, body } = args;
  try {
    await ipc.reset(path, parentOid, 'mixed');
    useCommitDraft.getState().setDraft(path, joinCommitMessage(summary, body));
    useCommitDraft.getState().setAmend(path, false);
    toast.success('Undid last commit');
    await useRepo.getState().refreshStatus();
    await useGraph.getState().reload(path);
    if (useSettings.getState().showCommitBox) {
      useUi.getState().focusCommitSummary();
    } else {
      useUi.getState().openDialog('commitBox');
    }
    return true;
  } catch (error) {
    toast.error(`Undo failed: ${(error as { message?: string }).message ?? error}`);
    return false;
  }
}
