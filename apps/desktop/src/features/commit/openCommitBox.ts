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
  if (show || amend) {
    useUi.getState().focusCommitSummary();
    return;
  }
  useUi.getState().openDialog('commitBox');
}
