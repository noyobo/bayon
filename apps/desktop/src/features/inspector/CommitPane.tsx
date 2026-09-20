import type { CommitFileInfo, CommitInfo } from '@bayon/core';
import { Button, Hint, PaneEmpty, Spinner } from '@bayon/design-system';
import { Layers, X } from 'lucide-react';
import { Fragment, lazy, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { fileViewFollowsSubject } from '@/features/ui/workspace';
import { InspectorFileListTools } from './InspectorFileListTools';
import { InspectorShell, InspectorTitle } from './InspectorShell';

const CommitDetails = lazy(() =>
  import('./CommitDetails').then((m) => ({ default: m.CommitDetails })),
);

/** A commit or a stash. Mount one per oid — the router keys it, so local state resets. */
export function CommitPane({ subject }: { subject: { kind: 'commit' | 'stash'; oid: string } }) {
  const { kind, oid } = subject;
  const repoPath = useRepo((s) => s.repo?.path);
  const multiDiffOid = useUi((s) => s.multiDiff?.oid ?? null);
  const inMultiDiff = multiDiffOid === oid;
  /** A stash reads its files by index, which only the store knows. */
  const stashIndex = useRepo((s) =>
    kind === 'stash' ? (s.stashes.find((entry) => entry.oid === oid)?.index ?? null) : null,
  );

  const [commit, setCommit] = useState<CommitInfo | null>(null);
  const [diffs, setDiffs] = useState<CommitFileInfo[]>([]);
  const [loadingDiffs, setLoadingDiffs] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [diffsError, setDiffsError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  useEffect(() => {
    if (!repoPath) {
      setCommit(null);
      setDiffs([]);
      setCommitError(null);
      setDiffsError(null);
      return;
    }
    const local = useGraph.getState().commits.find((c) => c.oid === oid) ?? null;
    setCommit(local);
    setDiffs([]);
    setCommitError(null);
    setDiffsError(null);
    setLoadingDiffs(true);
    let cancelled = false;
    if (!local) {
      void ipc
        .commitInfo(repoPath, oid)
        .then((info) => {
          if (!cancelled) setCommit(info);
        })
        .catch((error) => {
          if (cancelled) return;
          const message = String((error as { message?: string }).message ?? error);
          if (useUi.getState().previewHistoryOid === oid) {
            useUi.setState({ previewHistoryOid: null });
          }
          void logger.error('Could not load commit', {
            oid,
            path: repoPath,
            err: message.slice(0, 300),
          });
          toast.error(`Could not load commit: ${message}`);
          setCommitError(message);
        });
    }
    // MultiDiff owns the File dock — skip the Inspector file list fetch.
    if (useUi.getState().multiDiff?.oid === oid) {
      setLoadingDiffs(false);
      return () => {
        cancelled = true;
      };
    }
    void (
      stashIndex !== null ? ipc.stashFiles(repoPath, stashIndex) : ipc.commitFiles(repoPath, oid)
    )
      .then((result) => {
        if (!cancelled) setDiffs(result);
      })
      .catch((error) => {
        if (cancelled) return;
        const message = String((error as { message?: string }).message ?? error);
        void logger.warn('Could not load commit files', {
          oid,
          path: repoPath,
          err: message.slice(0, 300),
        });
        setDiffsError(message);
      })
      .finally(() => {
        if (!cancelled) setLoadingDiffs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [oid, repoPath, retrySeq, inMultiDiff, stashIndex]);

  const retry = () => setRetrySeq((n) => n + 1);

  return (
    <InspectorShell
      header={
        <Fragment>
          <InspectorTitle>{kind === 'stash' ? 'Stash' : 'Commit'}</InspectorTitle>
          <div className="ml-auto flex items-center gap-0.5">
            <InspectorFileListTools />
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
          </div>
        </Fragment>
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
        // `commitInfo` is still in flight. The old code fell through to the working
        // copy here, which is how a commit could paint over Changes (#135).
        <div className="flex h-full items-center justify-center">
          <Spinner className="size-4" />
        </div>
      )}
    </InspectorShell>
  );
}
