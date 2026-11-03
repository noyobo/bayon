import type { LucideIcon } from 'lucide-react';
import { Eye, FileDiff, History, UserRoundSearch } from 'lucide-react';
import { DiffModeGroup } from '@/features/diff/DiffModeGroup';
import { canPreviewFile } from '@/features/file-actions/operations';
import { type FileViewKind, useUi } from '@/features/ui/store';

/**
 * One control for the ways to read a file: Diff, File history, Blame, and — when
 * the type has a renderer — Preview. The current kind is the pressed button, so
 * leaving a preview is the same gesture as leaving Blame. Blame drops out when
 * there is nothing to blame, and Preview only appears for a previewable file.
 */
export function FileViewModeToggle({
  path,
  kind,
  oid,
  canBlame = true,
  onOpenFollow,
}: {
  path: string;
  kind: FileViewKind;
  oid?: string;
  canBlame?: boolean;
  onOpenFollow?: (kind: 'history' | 'blame', rev?: string | null) => void;
}) {
  const open = (next: FileViewKind, rev?: string | null) => {
    // History and Blame keep the caller's handler: those panels own the rev.
    if ((next === 'history' || next === 'blame') && onOpenFollow) {
      onOpenFollow(next, rev);
      return;
    }
    const ui = useUi.getState();
    if (next === 'history') ui.openFileHistory(path);
    else if (next === 'blame') ui.openBlame(path, rev ?? null);
    else if (next === 'preview') ui.openFilePreview(path, rev ?? oid ?? null);
    else ui.setFileViewKind('diff');
  };

  // Blame stays on the control when it is unavailable so the tip can say why;
  // Preview only appears for a file that has a renderer.
  const modes: {
    value: FileViewKind;
    label: string;
    hint?: string;
    icon: LucideIcon;
    disabled?: boolean;
  }[] = [
    { value: 'diff', label: 'Diff', icon: FileDiff },
    { value: 'history', label: 'File history', icon: History },
    {
      value: 'blame',
      label: 'Blame',
      hint: !canBlame ? 'No commits to blame yet' : oid ? 'Blame at this commit' : undefined,
      icon: UserRoundSearch,
      disabled: !canBlame,
    },
    ...(canPreviewFile(path) ? [{ value: 'preview' as const, label: 'Preview', icon: Eye }] : []),
  ];

  return (
    <DiffModeGroup
      label={`Read ${path} as`}
      value={kind}
      options={modes}
      onChange={(next) => open(next, oid ?? null)}
    />
  );
}
