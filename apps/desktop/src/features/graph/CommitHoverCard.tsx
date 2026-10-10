import type { CommitInfo } from '@bayon/core';
import { issueNumbers, parseForgeRemote, pickForgeRemote, webUrl } from '@bayon/core';
import {
  cn,
  compactActionClass,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipTrigger,
  useHintsSuspended,
} from '@bayon/design-system';
import { Copy, History } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { GithubIcon } from '@/components/BrandIcons';
import { CommitBody } from '@/components/CommitBody';
import { DiffStat } from '@/components/DiffStat';
import { IssueText } from '@/components/IssueText';
import { ipc, openExternal } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { formatDate, timeAgo } from '@/shared/utils';

type CommitStats = { files: number; additions: number; deletions: number };

const statsCache = new Map<string, CommitStats>();

function forgeOpenLabel(kind: string | undefined): string {
  switch (kind) {
    case 'github':
      return 'Open on GitHub';
    case 'gitlab':
      return 'Open on GitLab';
    case 'bitbucket':
    case 'bitbucket-server':
      return 'Open on Bitbucket';
    default:
      return 'Open on remote';
  }
}

function CommitHoverCard({
  commit,
  stats,
  remoteUrl,
  refChips,
}: {
  commit: CommitInfo;
  stats: CommitStats | null;
  remoteUrl: string | null;
  refChips?: ReactNode;
}) {
  const forge = remoteUrl ? parseForgeRemote(remoteUrl) : null;
  const commitUrl =
    remoteUrl != null ? webUrl(remoteUrl, { kind: 'commit', oid: commit.oid }) : null;
  const shortOid = commit.shortOid.slice(0, 7);
  const body = commit.body?.trim() ?? '';
  const issues = issueNumbers(commit.summary, commit.body);

  const copyHash = () => {
    void copyToClipboard(commit.oid, 'Commit hash copied');
  };

  const openRemote = () => {
    if (!commitUrl) return;
    void openExternal(commitUrl);
  };

  return (
    <div className="flex w-[22rem] flex-col overflow-hidden text-left text-xs text-foreground">
      <div className="flex select-text flex-col gap-2 px-3 pt-3 pb-2">
        <div className="flex items-center gap-2 text-muted">
          <Avatar name={commit.author.name} email={commit.author.email} size={18} />
          <span className="min-w-0 truncate font-medium text-foreground">{commit.author.name}</span>
          <History className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {timeAgo(commit.author.time)}
            <span className="text-faint"> ({formatDate(commit.author.time)})</span>
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <p className="font-medium leading-snug [overflow-wrap:anywhere]">
            <IssueText text={commit.summary || '(no message)'} issues={issues} />
          </p>
          {body && (
            <div
              className="max-h-28 overflow-y-auto overscroll-contain"
              onWheel={(event) => event.stopPropagation()}
            >
              <CommitBody text={body} issues={issues} />
            </div>
          )}
        </div>
        <p className="whitespace-nowrap font-mono text-[11px] text-muted">
          {stats == null ? (
            <span className="text-faint">Loading…</span>
          ) : (
            <>
              {stats.files} file{stats.files === 1 ? '' : 's'}
              {(stats.additions > 0 || stats.deletions > 0) && (
                <>
                  {' '}
                  <DiffStat additions={stats.additions} deletions={stats.deletions} />
                </>
              )}
            </>
          )}
        </p>
      </div>
      <div className="flex items-center gap-3 px-2 pb-2 text-[11px] text-muted">
        <button
          type="button"
          className={cn(
            compactActionClass,
            'min-w-0 gap-1.5 py-1 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
          )}
          onClick={(e) => {
            e.stopPropagation();
            if (window.getSelection()?.isCollapsed === false) return;
            copyHash();
          }}
        >
          <Copy className="size-3.5 shrink-0" aria-hidden />
          <span className="select-text font-mono">{shortOid}</span>
        </button>
        {commitUrl && (
          <button
            type="button"
            className={cn(
              compactActionClass,
              'ml-auto min-w-0 gap-1.5 py-1 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
            )}
            onClick={(e) => {
              e.stopPropagation();
              openRemote();
            }}
          >
            <GithubIcon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{forgeOpenLabel(forge?.kind)}</span>
          </button>
        )}
      </div>
      {refChips && commit.refs.some((ref) => ref.kind !== 'tag') && (
        <div className="border-t border-border-subtle px-3 py-2">{refChips}</div>
      )}
    </div>
  );
}

/** Rich Graph commit hover — avatar, message, +/− stats, copy hash / open on remote. */
export function CommitHoverTip({
  commit,
  children,
  refChips,
  disabled = false,
  side = 'right',
}: {
  commit: CommitInfo;
  children: ReactNode;
  refChips?: ReactNode;
  disabled?: boolean;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  const suspended = useHintsSuspended();
  const path = useRepo((s) => s.repo?.path ?? '');
  const remotes = useRepo((s) => s.remotes);
  const branches = useRepo((s) => s.branches);
  const [open, setOpen] = useState(false);
  const [stats, setStats] = useState<CommitStats | null>(() => statsCache.get(commit.oid) ?? null);

  const head = branches.find((b) => b.isHead);
  const remote = pickForgeRemote(remotes, head?.upstream ?? null);
  const remoteUrl = remote?.url ?? null;

  useEffect(() => {
    setStats(statsCache.get(commit.oid) ?? null);
  }, [commit.oid]);

  useEffect(() => {
    if (!open || !path || statsCache.has(commit.oid)) return;
    let cancelled = false;
    void ipc.commitFiles(path, commit.oid).then((files) => {
      const next = {
        files: files.length,
        additions: files.reduce((sum, f) => sum + f.additions, 0),
        deletions: files.reduce((sum, f) => sum + f.deletions, 0),
      };
      statsCache.set(commit.oid, next);
      if (!cancelled) setStats(next);
    });
    return () => {
      cancelled = true;
    };
  }, [open, path, commit.oid]);

  return (
    <Tooltip
      open={disabled || suspended ? false : open}
      onOpenChange={setOpen}
      delayDuration={450}
      disableHoverableContent={false}
    >
      <TooltipTrigger asChild>
        <span className="flex h-full min-w-0 flex-1">{children}</span>
      </TooltipTrigger>
      <TooltipContent
        side={side}
        sideOffset={8}
        className="pointer-events-auto max-w-none rounded-shape-lg p-0"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {/* overflow on an inner shell — Content stays overflow-visible for the arrow */}
        <div className="overflow-hidden rounded-shape-lg">
          <CommitHoverCard
            commit={commit}
            stats={stats}
            remoteUrl={remoteUrl}
            refChips={refChips}
          />
        </div>
        <TooltipArrow />
      </TooltipContent>
    </Tooltip>
  );
}
