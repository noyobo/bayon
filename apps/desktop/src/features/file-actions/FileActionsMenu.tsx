import type { RemoteInfo } from '@bayon/core';
import { DropdownMenuItem, DropdownMenuSeparator } from '@bayon/design-system';
import { Clock, Copy, ExternalLink, Eye, Folder, Globe, UserRoundSearch } from 'lucide-react';
import { Fragment } from 'react';
import { EditorIcon } from '@/components/EditorIcon';
import type { ExternalEditor } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { fileMenuItemDisabled } from './fileMenu';
import {
  buildFileRemoteUrl,
  canPreviewFile,
  copyAbsolutePathAction,
  copyRelativePathAction,
  type FileActionContext,
  getOpenInEditorLabel,
  getRevealLabel,
  openFilePreviewAction,
  openInEditorAction,
  openWithDefaultAction,
  revealFileAction,
  viewOnRemoteAction,
} from './operations';

export interface FileActionsMenuProps {
  repoPath: string;
  filePath: string;
  source: string;
  externalEditor: ExternalEditor;
  remotes: RemoteInfo[];
  headBranch: string | null;
  /** Extra items in the Open group (submodule, Edit in app). */
  openExtra?: React.ReactNode;
  /** Blame this path at a commit (Inspector). */
  blameAtOid?: string;
  /** Set when the path has no commits to blame (new / untracked). */
  blameDisabled?: boolean;
  /** Directory row: file-only actions stay visible and disabled. */
  folder?: boolean;
  onOpenHistory?: () => void;
  onOpenBlame?: (oid?: string) => void;
}

/**
 * Shared file chrome: Inspect, Open, then Copy / remote.
 */
export function FileActionsMenu({
  repoPath,
  filePath,
  source,
  externalEditor,
  remotes,
  headBranch,
  openExtra,
  blameAtOid,
  blameDisabled = false,
  folder = false,
  onOpenHistory,
  onOpenBlame,
}: FileActionsMenuProps) {
  const ctx: FileActionContext = { repoPath, filePath, source };
  const forgeFileUrl = buildFileRemoteUrl(filePath, remotes, headBranch);

  return (
    <Fragment>
      {blameAtOid && (
        <DropdownMenuItem
          disabled={fileMenuItemDisabled('blame', folder)}
          onClick={() =>
            onOpenBlame ? onOpenBlame(blameAtOid) : useUi.getState().openBlame(filePath, blameAtOid)
          }
        >
          <UserRoundSearch /> Blame at this commit
        </DropdownMenuItem>
      )}
      <DropdownMenuItem
        disabled={fileMenuItemDisabled('blame', folder, blameDisabled)}
        onClick={() => (onOpenBlame ? onOpenBlame() : useUi.getState().openBlame(filePath))}
      >
        <UserRoundSearch /> Blame
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={fileMenuItemDisabled('history', folder)}
        onClick={() =>
          onOpenHistory ? onOpenHistory() : useUi.getState().openFileHistory(filePath)
        }
      >
        <Clock /> File history
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => void revealFileAction(ctx)}>
        <Folder /> {getRevealLabel()}
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={externalEditor === 'none'}
        onClick={() => void openInEditorAction(ctx, externalEditor)}
      >
        <EditorIcon id={externalEditor} /> {getOpenInEditorLabel(externalEditor)}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void openWithDefaultAction(ctx)}>
        <ExternalLink /> Open with Default Program
      </DropdownMenuItem>
      {canPreviewFile(filePath) && !folder && (
        <DropdownMenuItem onClick={() => openFilePreviewAction(ctx, blameAtOid)}>
          <Eye /> Preview
        </DropdownMenuItem>
      )}
      {openExtra}
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => void copyAbsolutePathAction(ctx)}>
        <Copy /> Copy File Path
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void copyRelativePathAction(ctx)}>
        <Copy /> Copy Relative File Path
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={fileMenuItemDisabled('remote', folder, !forgeFileUrl)}
        onClick={() => void viewOnRemoteAction(ctx, remotes, headBranch)}
      >
        <Globe /> View on Remote
      </DropdownMenuItem>
    </Fragment>
  );
}
