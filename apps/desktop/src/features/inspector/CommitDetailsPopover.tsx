import { type CommitInfo, issueNumbers } from '@bayon/core';
import { Button, Hint, Spinner } from '@bayon/design-system';
import { Popover, PopoverContent, PopoverTrigger } from '@bayon/design-system/popover';
import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { CommitBody } from '@/components/CommitBody';
import { IssueText } from '@/components/IssueText';
import { RelativeTime } from '@/components/RelativeTime';
import { ipc } from '@/core/ipc';
import { copyToClipboard } from '@/shared/opFeedback';

/** Read-only commit details, loaded on demand without mounting Inspector's file list. */
export function CommitDetailsPopover({ repoPath, oid }: { repoPath: string; oid: string }) {
  return <CommitDetailsPopoverBody key={`${repoPath}:${oid}`} repoPath={repoPath} oid={oid} />;
}

function CommitDetailsPopoverBody({ repoPath, oid }: { repoPath: string; oid: string }) {
  const [open, setOpen] = useState(false);
  const [commit, setCommit] = useState<CommitInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!open || commit) return;
    let cancelled = false;
    setError(null);
    void ipc
      .commitInfo(repoPath, oid)
      .then((result) => {
        if (!cancelled) setCommit(result);
      })
      .catch((error) => {
        if (!cancelled) setError(String((error as { message?: string }).message ?? error));
      });
    return () => {
      cancelled = true;
    };
  }, [open, repoPath, oid, retry, commit]);
  const issues = commit ? issueNumbers(commit.summary, commit.body) : [];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label="View commit details">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="font-mono text-xs"
            aria-label="View commit details"
          >
            {oid.slice(0, 7)}
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent
        align="start"
        aria-label="Commit details"
        className="w-96 max-w-[var(--radix-popover-content-available-width)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-3"
      >
        {error ? (
          <div role="alert" className="flex flex-col gap-2 text-xs text-muted">
            <p>Could not load commit details</p>
            <Button variant="ghost" size="sm" onClick={() => setRetry((n) => n + 1)}>
              Retry
            </Button>
          </div>
        ) : !commit ? (
          <div
            role="status"
            aria-label="Loading commit details"
            className="flex justify-center p-3"
          >
            <Spinner className="size-4" />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="max-h-80 overflow-y-auto select-text break-words text-xs">
              <p className="font-semibold text-foreground">
                <IssueText text={commit.summary} issues={issues} />
              </p>
              {commit.body?.trim() && (
                <div className="mt-3">
                  <CommitBody text={commit.body} issues={issues} />
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 border-t border-border-subtle pt-2 text-xs">
              <Avatar name={commit.author.name} email={commit.author.email} size={20} />
              <span className="min-w-0 flex-1 truncate text-foreground">{commit.author.name}</span>
              <RelativeTime time={commit.author.time} className="text-faint" />
              <Hint label="Copy full hash">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Copy commit hash"
                  onClick={() => void copyToClipboard(commit.oid, 'Commit hash copied')}
                >
                  <Copy className="size-3.5" />
                </Button>
              </Hint>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
