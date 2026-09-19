import type { CommitFileInfo, CommitInfo } from '@angkorgit/core';
import {
  Button,
  Hint,
  PaneEmpty,
  PaneHeader,
  Spinner,
  ToggleButton,
} from '@angkorgit/design-system';
import { FolderTree, Layers, Search, X } from 'lucide-react';
import { Fragment, lazy, Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { fileViewFollowsSubject, followFileSubject } from '@/features/ui/workspace';

const WorkingCopyPanel = lazy(() =>
  import('@/features/commit/WorkingCopyPanel').then((m) => ({ default: m.WorkingCopyPanel })),
);
const CommitDetails = lazy(() =>
  import('./CommitDetails').then((m) => ({ default: m.CommitDetails })),
);

export function Inspector() {
  const inspectorOid = useGraph((s) => s.inspectorOid);
  const multiDiffOid = useUi((s) => s.multiDiff?.oid ?? null);
  const inMultiDiff = !!inspectorOid && multiDiffOid === inspectorOid;
  const repoPath = useRepo((s) => s.repo?.path);
  const fileTree = useUi((s) => s.fileTree);
  const setFileTree = useUi((s) => s.setFileTree);

  const [commit, setCommit] = useState<CommitInfo | null>(null);
  const [diffs, setDiffs] = useState<CommitFileInfo[]>([]);
  const [loadingDiffs, setLoadingDiffs] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [diffsError, setDiffsError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  useEffect(() => {
    if (!inspectorOid) {
      const { fileView, closeCenterDiff, openCenterDiff } = useUi.getState();
      const follow = followFileSubject(fileView, null);
      if (follow.action === 'close') closeCenterDiff();
      else if (follow.action === 'update') openCenterDiff({ path: follow.path, oid: follow.oid });
    }

    if (!inspectorOid || !repoPath) {
      setCommit(null);
      setDiffs([]);
      setCommitError(null);
      setDiffsError(null);
      return;
    }
    const local = useGraph.getState().commits.find((c) => c.oid === inspectorOid) ?? null;
    setCommit(local);
    setDiffs([]);
    setCommitError(null);
    setDiffsError(null);
    setLoadingDiffs(true);
    let cancelled = false;
    if (!local) {
      void ipc
        .commitInfo(repoPath, inspectorOid)
        .then((info) => {
          if (!cancelled) setCommit(info);
        })
        .catch((error) => {
          if (cancelled) return;
          const message = String((error as { message?: string }).message ?? error);
          toast.error(`Could not load commit: ${message}`);
          setCommitError(message);
        });
    }
    // MultiDiff owns the File dock — skip the Inspector file list fetch.
    if (useUi.getState().multiDiff?.oid === inspectorOid) {
      setLoadingDiffs(false);
      return () => {
        cancelled = true;
      };
    }
    const stash = useRepo.getState().stashes.find((s) => s.oid === inspectorOid);
    void (stash ? ipc.stashFiles(repoPath, stash.index) : ipc.commitFiles(repoPath, inspectorOid))
      .then((result) => {
        if (!cancelled) setDiffs(result);
      })
      .catch((error) => {
        if (cancelled) return;
        setDiffsError(String((error as { message?: string }).message ?? error));
      })
      .finally(() => {
        if (!cancelled) setLoadingDiffs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inspectorOid, repoPath, retrySeq, inMultiDiff]);

  const retry = () => setRetrySeq((n) => n + 1);
  const fileFilterOpen = useUi((s) => s.fileFilterOpen);
  const setFileFilterOpen = useUi((s) => s.setFileFilterOpen);
  const isStash = useRepo(
    (s) => !!inspectorOid && s.stashes.some((entry) => entry.oid === inspectorOid),
  );

  return (
    <aside className="flex h-full flex-col bg-transparent" aria-label="Inspector">
      <PaneHeader>
        <span className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">
          {commit || commitError ? (isStash ? 'Stash' : 'Commit') : 'Working copy'}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <Hint label={fileFilterOpen ? 'Hide file filter' : 'Filter files'}>
            <ToggleButton
              pressed={fileFilterOpen}
              aria-label={fileFilterOpen ? 'Hide file filter' : 'Filter files'}
              onClick={() => setFileFilterOpen(!fileFilterOpen)}
            >
              <Search className="size-3.5" />
            </ToggleButton>
          </Hint>
          <span className="mx-1 h-4 w-px bg-border-subtle" />
          <Hint label={fileTree ? 'Show flat file list' : 'Show folder tree'}>
            <ToggleButton
              pressed={fileTree}
              aria-label={fileTree ? 'Show flat file list' : 'Show folder tree'}
              onClick={() => setFileTree(!fileTree)}
            >
              <FolderTree className="size-3.5" />
            </ToggleButton>
          </Hint>
          {(commit || commitError) && (
            <Fragment>
              <span className="mx-1 h-4 w-px bg-border-subtle" />
              <Hint label="Back to working copy">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Back to working copy"
                  onClick={() => {
                    const ui = useUi.getState();
                    useGraph.getState().select(null);
                    if (!fileViewFollowsSubject(ui.fileView)) ui.closeCenterDiff();
                  }}
                >
                  <X className="size-3.5" />
                </Button>
              </Hint>
            </Fragment>
          )}
        </div>
      </PaneHeader>

      <div className="min-h-0 flex-1 overflow-hidden">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center">
              <Spinner className="size-4" />
            </div>
          }
        >
          {inMultiDiff ? (
            <PaneEmpty
              icon={<Layers />}
              title="Changes are in MultiDiff"
              description="Every file from this commit is stacked in the File dock. Press Esc to close, or select a commit on the current branch for the usual file list."
            />
          ) : commit ? (
            <CommitDetails
              key={commit.oid}
              commit={commit}
              diffs={diffs}
              loading={loadingDiffs}
              error={diffsError}
              onRetry={retry}
            />
          ) : commitError ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
              <p className="text-xs text-danger [overflow-wrap:anywhere]">
                Could not load commit: {commitError}
              </p>
              <Button variant="ghost" size="sm" onClick={retry}>
                Retry
              </Button>
            </div>
          ) : (
            <WorkingCopyPanel />
          )}
        </Suspense>
      </div>
    </aside>
  );
}
