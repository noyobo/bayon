import type { RepoState } from '@bayon/core';
import {
  firstConflictLabels,
  parseConflicts,
  serializeResolution,
  takeAllConflictSide,
} from '@bayon/core';
import { Button, Hint } from '@bayon/design-system';
import { Ban, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { ipc } from '@/core/ipc';
import { openInEditorAction } from '@/features/file-actions/operations';
import { useGraph } from '@/features/graph/store';
import { abortMergeFlow } from '@/features/repository/merge';
import { useRepo } from '@/features/repository/store';
import { useEditors } from '@/features/settings/editors';
import { type ExternalEditor, externalEditorLabel, useSettings } from '@/features/settings/store';

const IN_PROGRESS: ReadonlySet<RepoState> = new Set(['merge', 'rebase', 'cherrypick', 'revert']);

function operationTitle(state: RepoState): string {
  switch (state) {
    case 'merge':
      return 'Merge in progress';
    case 'rebase':
      return 'Rebase in progress';
    case 'cherrypick':
      return 'Cherry-pick in progress';
    case 'revert':
      return 'Revert in progress';
    default:
      return 'Operation in progress';
  }
}

function operationCopy(
  state: RepoState,
  ours: string,
  theirs: string,
  conflictCount: number,
): string {
  const count =
    conflictCount > 0 ? ` ${conflictCount} conflicted file${conflictCount === 1 ? '' : 's'}.` : '';
  switch (state) {
    case 'merge':
      return `Merging ${theirs} into ${ours}.${count} Take one side for all files, open them in your editor, or abort.`;
    case 'rebase':
      return `Rebasing onto ${ours}${theirs !== 'incoming' ? ` (${theirs})` : ''}.${count} Take one side for all files, open them in your editor, or abort.`;
    case 'cherrypick':
      return `Cherry-picking onto ${ours}.${count} Take one side for all files, open them in your editor, or abort.`;
    case 'revert':
      return `Revert in progress on ${ours}.${count} Take one side for all files, open them in your editor, or abort.`;
    default:
      return `Resolve conflicts or abort.${count}`;
  }
}

async function abortInProgress(path: string, state: RepoState): Promise<void> {
  if (state === 'merge') {
    await abortMergeFlow(path);
    return;
  }
  if (state === 'rebase') {
    const ok = await confirmDialog({
      title: 'Abort rebase?',
      description: 'This restores the branch to where it was before the rebase started.',
      confirmLabel: 'Abort rebase',
      destructive: true,
    });
    if (!ok) return;
    try {
      await ipc.rebaseAbort(path);
      toast.success('Rebase aborted');
    } catch (error) {
      toast.error(`Abort failed: ${(error as { message?: string }).message ?? error}`);
      return;
    }
    await useRepo.getState().refresh();
    await useGraph.getState().reload(path);
    return;
  }
  const label = state === 'cherrypick' ? 'cherry-pick' : 'revert';
  const ok = await confirmDialog({
    title: `Abort ${label}?`,
    description: `This restores the branch to where it was before the ${label} started.`,
    confirmLabel: `Abort ${label}`,
    destructive: true,
  });
  if (!ok) return;
  try {
    await ipc.operationAbort(path);
    toast.success(`${label === 'cherry-pick' ? 'Cherry-pick' : 'Revert'} aborted`);
  } catch (error) {
    toast.error(`Abort failed: ${(error as { message?: string }).message ?? error}`);
    return;
  }
  await useRepo.getState().refresh();
  await useGraph.getState().reload(path);
}

async function resolveAllToSide(
  path: string,
  files: string[],
  side: 'current' | 'incoming',
): Promise<void> {
  const label = side === 'current' ? 'ours' : 'theirs';
  const ok = await confirmDialog({
    title: `Use ${label} for all conflicts?`,
    description: `Every conflicted file will take the ${label} version. This cannot be undone except by aborting the operation.`,
    confirmLabel: `Use ${label}`,
    destructive: true,
  });
  if (!ok) return;
  try {
    for (const file of files) {
      const cf = await ipc.conflictRead(path, file);
      const content = serializeResolution(takeAllConflictSide(parseConflicts(cf.content), side));
      await ipc.conflictResolve(path, file, content);
    }
    toast.success(`Took ${label} for ${files.length} file${files.length === 1 ? '' : 's'}`);
    await useRepo.getState().refreshStatus();
  } catch (error) {
    toast.error(`Could not resolve conflicts: ${(error as { message?: string }).message ?? error}`);
  }
}

export function WorkingCopyOpBanner({ path }: { path: string }) {
  const repo = useRepo((s) => s.repo);
  const conflicts = useRepo((s) => s.conflicts);
  const state = repo?.state;
  const headBranch = repo?.headBranch ?? 'HEAD';
  const externalEditor = useSettings((s) => s.externalEditor);
  const editorsLoading = useEditors((s) => s.loading);
  const editors = useEditors((s) => s.editors);
  const [incoming, setIncoming] = useState('incoming');

  const show = state != null && IN_PROGRESS.has(state);
  const hasConflicts = conflicts.length > 0;
  const editorReady =
    externalEditor !== 'none' && (editorsLoading || editors.some((e) => e.id === externalEditor));

  useEffect(() => {
    if (!show || !hasConflicts || !path) {
      setIncoming('incoming');
      return;
    }
    let cancelled = false;
    void ipc
      .conflictRead(path, conflicts[0])
      .then((cf) => {
        if (cancelled) return;
        const labels = firstConflictLabels(parseConflicts(cf.content));
        if (labels?.incoming) setIncoming(labels.incoming);
      })
      .catch(() => {
        if (!cancelled) setIncoming('incoming');
      });
    return () => {
      cancelled = true;
    };
  }, [show, hasConflicts, path, conflicts]);

  if (!show || !state) return null;

  const ours = headBranch || 'HEAD';
  const theirs = incoming === 'HEAD' || incoming === '' ? 'incoming' : incoming;

  const openConflicts = async () => {
    if (!editorReady) return;
    for (const file of conflicts) {
      await openInEditorAction(
        { repoPath: path, filePath: file, source: 'working-copy-op-banner' },
        externalEditor as ExternalEditor,
      );
    }
  };

  return (
    <div
      className="mb-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-2"
      role="status"
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
        {operationTitle(state)}
      </div>
      <p className="mt-0.5 text-xs leading-relaxed text-muted">
        {operationCopy(state, ours, theirs, conflicts.length)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {hasConflicts && (
          <>
            <Hint label={`Take ${ours} for every conflicted file`}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void resolveAllToSide(path, conflicts, 'current')}
              >
                Use ours
              </Button>
            </Hint>
            <Hint label={`Take ${theirs} for every conflicted file`}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void resolveAllToSide(path, conflicts, 'incoming')}
              >
                Use theirs
              </Button>
            </Hint>
            <Hint
              label={
                editorReady
                  ? `Open conflicted files in ${externalEditorLabel(externalEditor)}`
                  : 'Configure an external editor in Settings → Integrations'
              }
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={!editorReady}
                onClick={() => void openConflicts()}
              >
                <ExternalLink className="size-3" />
                Open in {externalEditorLabel(externalEditor)}
              </Button>
            </Hint>
          </>
        )}
        <Hint label="Restore the branch to the state before this operation started">
          <Button
            variant="secondary"
            size="sm"
            className="text-danger hover:text-danger"
            onClick={() => void abortInProgress(path, state)}
          >
            <Ban className="size-3" /> Abort
          </Button>
        </Hint>
      </div>
    </div>
  );
}
