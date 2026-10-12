import type { CommitFileInfo, CommitInfo } from '@bayon/core';
import { Button, Hint, Spinner } from '@bayon/design-system';
import { X } from 'lucide-react';
import { Fragment, lazy, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { clearParkedHistoryOid, showChanges } from '@/features/ui/workspaceNavigation';
import { InspectorShell, InspectorTitle } from './InspectorShell';

const CommitDetails = lazy(() =>
  import('./CommitDetails').then((m) => ({ default: m.CommitDetails })),
);

/** A commit or a stash. Mount one per oid — the router keys it, so local state resets. */
export function CommitPane({ subject }: { subject: { kind: 'commit' | 'stash'; oid: string } }) {
  const { kind, oid } = subject;
  const repoPath = useRepo((s) => s.repo?.path);
  /** A stash reads its files by index, which only the store knows. */
  const stashIndex = useRepo((s) =>
    kind === 'stash' ? (s.stashes.find((entry) => entry.oid === oid)?.index ?? null) : null,
  );

  const [commit, setCommit] = useState<CommitInfo | null>(
    () => useGraph.getState().commits.find((entry) => entry.oid === oid) ?? null,
  );
  const cachedFiles = () =>
    repoPath && kind === 'commit' ? ipc.peekCommitFiles(repoPath, oid) : undefined;
  const [diffs, setDiffs] = useState<CommitFileInfo[]>(() => cachedFiles() ?? []);
  const [loadingDiffs, setLoadingDiffs] = useState(() => cachedFiles() === undefined);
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
    const cached = cachedFiles();
    setDiffs(cached ?? []);
    setCommitError(null);
    setDiffsError(null);
    setLoadingDiffs(cached === undefined);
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
            clearParkedHistoryOid(oid);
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
  }, [oid, repoPath, retrySeq, stashIndex]);

  const retry = () => setRetrySeq((n) => n + 1);

  const title = kind === 'stash' ? 'Stash' : 'Commit';
  const back = (
    <Hint label="Back to working copy">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Back to working copy"
        onClick={showChanges}
      >
        <X className="size-3.5" />
      </Button>
    </Hint>
  );

  return (
    <InspectorShell
      // Loaded: CommitDetails owns the one merged file bar (title + tools + close),
      // so the pane needs no second header. Loading/error: a minimal header keeps
      // the title and the way back to the working copy.
      header={
        commit ? undefined : (
          <Fragment>
            <InspectorTitle>{title}</InspectorTitle>
            <div className="ml-auto flex items-center gap-0.5">{back}</div>
          </Fragment>
        )
      }
    >
      {commit ? (
        <CommitDetails
          commit={commit}
          diffs={diffs}
          loading={loadingDiffs}
          error={diffsError}
          onRetry={retry}
          title={title}
          back={back}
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
