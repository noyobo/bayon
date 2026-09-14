import { issueHref, issueNumbers, pickForgeRemote, splitIssueRefs } from '@angkorgit/core';
import { type MouseEvent, Fragment, useMemo } from 'react';
import { toast } from 'sonner';
import { openExternal } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';

function useIssueRemoteUrl() {
  const remotes = useRepo((s) => s.remotes);
  const headUpstream = useRepo(
    (s) => s.branches.find((branch) => !branch.isRemote && branch.isHead)?.upstream ?? null,
  );
  return useMemo(
    () => pickForgeRemote(remotes, headUpstream)?.url ?? null,
    [remotes, headUpstream],
  );
}

function openIssue(href: string, event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
  void openExternal(href).catch(() => {
    toast.error('Could not open the issue');
  });
}

export function IssueText({ text }: { text: string }) {
  const remoteUrl = useIssueRemoteUrl();
  const parts = useMemo(() => splitIssueRefs(text), [text]);
  const canLink = issueHref(remoteUrl, 1) != null;

  if (!canLink) return text;

  return (
    <Fragment>
      {parts.map((part, index) => {
        const href = part.issue != null ? issueHref(remoteUrl, part.issue) : null;
        if (!href) return <Fragment key={index}>{part.text}</Fragment>;
        return (
          <a
            key={index}
            href={href}
            className="text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
            onClick={(event) => openIssue(href, event)}
          >
            {part.text}
          </a>
        );
      })}
    </Fragment>
  );
}

/** Shrink-wrapped `#N` from summary and body so a truncated row still shows them. */
export function IssueChips({ summary, body }: { summary: string; body?: string | null }) {
  const remoteUrl = useIssueRemoteUrl();
  const numbers = useMemo(() => issueNumbers(summary, body), [summary, body]);
  if (numbers.length === 0) return null;

  return (
    <span className="flex shrink-0 items-center gap-1">
      {numbers.map((issue) => {
        const href = issueHref(remoteUrl, issue);
        const label = `#${issue}`;
        if (!href) {
          return (
            <span key={issue} className="text-[11px] text-primary">
              {label}
            </span>
          );
        }
        return (
          <a
            key={issue}
            href={href}
            aria-label={`Issue ${issue}`}
            className="text-[11px] text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
            onClick={(event) => openIssue(href, event)}
          >
            {label}
          </a>
        );
      })}
    </span>
  );
}
