import { issueHref, issueNumbers, pickForgeRemote, splitIssueRefs } from '@angkorgit/core';
import { Fragment, type MouseEvent } from 'react';
import { toast } from 'sonner';
import { openExternal } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';

function useIssueRemoteUrl() {
  const remotes = useRepo((s) => s.remotes);
  const headUpstream = useRepo(
    (s) => s.branches.find((branch) => !branch.isRemote && branch.isHead)?.upstream ?? null,
  );
  return pickForgeRemote(remotes, headUpstream)?.url ?? null;
}

function openIssue(href: string, issue: number, event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
  if (event.metaKey || event.ctrlKey) {
    void openExternal(href).catch(() => {
      toast.error('Could not open the issue');
    });
    return;
  }
  useUi.getState().openBrowserView({ url: href, label: `Issue #${issue}` });
}

export function IssueText({ text }: { text: string }) {
  const remoteUrl = useIssueRemoteUrl();
  const parts = splitIssueRefs(text);
  const canLink = issueHref(remoteUrl, 1) != null;

  if (!canLink) return text;

  return (
    <Fragment>
      {parts.map((part, index) => {
        const issue = part.issue;
        const href = issue != null ? issueHref(remoteUrl, issue) : null;
        if (!href) return <Fragment key={index}>{part.text}</Fragment>;
        return (
          <a
            key={index}
            href={href}
            className="text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
            onClick={(event) => openIssue(href, issue, event)}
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
  const numbers = issueNumbers(summary, body);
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
            onClick={(event) => openIssue(href, issue, event)}
          >
            {label}
          </a>
        );
      })}
    </span>
  );
}
