import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { useCommitDraft } from './store';

/**
 * Focus the inline Working Copy commit box when it is visible; otherwise open the
 * Commit box dialog (Appearance → Commit box off, and not already in amend).
 */
export function focusOrOpenCommitBox(): void {
  const path = useRepo.getState().repo?.path ?? '';
  const show = useSettings.getState().showCommitBox;
  const amend = !!path && useCommitDraft.getState().amendFor === path;
  useCommitDraft.getState().setReword(null);
  if (show || amend) {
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
