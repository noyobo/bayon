import { forgeNoun, isAiConfigured, pickForgeRemote } from '@angkorgit/core';
import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  Kbd,
  useArrowFocusGroup,
} from '@angkorgit/design-system';
import {
  Check,
  Columns3,
  GitBranch,
  GitPullRequest,
  PanelLeft,
  PanelsRightBottom,
  Pencil,
  RefreshCw,
  Settings,
  Sparkles,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { appVersion, openExternal } from '@/core/ipc';
import { useForge } from '@/features/forge/store';
import { fetchOperation } from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { switchDesktopSurface } from '@/features/ui/desktopSurface';
import { useUi } from '@/features/ui/store';
import {
  autoFetchPeriodLabel,
  capCount,
  currentPullRequestUrl,
  formatDate,
  modKey,
  timeAgo,
} from '@/shared/utils';

const ZOOM_LEVELS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200];

export function StatusBar() {
  const focusGroup = useArrowFocusGroup({
    axis: 'horizontal',
    circular: true,
    memorizeCurrent: true,
  });
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const remotes = useRepo((s) => s.remotes);
  const zoom = useSettings((s) => s.zoom);
  const setZoom = useSettings((s) => s.setZoom);
  const ai = useSettings((s) => s.ai);
  const aiReachable = useSettings((s) => s.aiReachable);
  const aiLastUsedAt = useSettings((s) => s.aiLastUsedAt);
  const aiConfigured = isAiConfigured(ai);
  const autoFetchMinutes = useSettings((s) => s.autoFetchMinutes);
  const lastFetchedAt = useRepo((s) => {
    const path = s.repo?.path;
    return path ? (s.lastFetchedAt[path] ?? null) : null;
  });
  const [version, setVersion] = useState('');
  const [, setFetchedTick] = useState(0);

  useEffect(() => {
    void appVersion().then(setVersion);
  }, []);

  useEffect(() => {
    if (lastFetchedAt == null) return;
    const id = window.setInterval(() => setFetchedTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, [lastFetchedAt]);

  const branches = useRepo((s) => s.branches);
  const busy = useRepo((s) => s.busy);
  const changes = status?.files.length ?? 0;
  const ahead = status?.ahead ?? 0;
  const behind = status?.behind ?? 0;
  const branch = repo?.isDetached
    ? `detached @ ${repo.headOid?.slice(0, 8) ?? '?'}`
    : repo?.headBranch;
  const headUpstream = branches.find((b) => !b.isRemote && b.isHead)?.upstream ?? null;
  const unpublished = Boolean(repo && !repo.isDetached && repo.headBranch && !headUpstream);
  const showDivergence = Boolean(repo && !repo.isDetached && repo.headBranch);
  const prUrl = currentPullRequestUrl(repo, pickForgeRemote(remotes, headUpstream)?.url);
  const forgeRepoPath = useForge((s) => s.repoPath);
  const forgeRemote = useForge((s) => s.remote);
  const forgeAccount = useForge((s) => s.hasAccount);
  const openDialog = useUi((s) => s.openDialog);
  const workspaceLayout = useUi((s) => s.workspaceLayout);
  const setWorkspaceLayout = useUi((s) => s.setWorkspaceLayout);
  const forgeCurrent = forgeRepoPath !== null && forgeRepoPath === repo?.path;
  const createInApp = forgeCurrent && !!forgeRemote && forgeAccount;
  const prNoun = forgeNoun(forgeCurrent ? forgeRemote?.kind : null);
  const fetchPeriod = autoFetchPeriodLabel(autoFetchMinutes);

  return (
    <footer
      {...focusGroup}
      role="toolbar"
      aria-label="Repository status"
      className="flex h-6 shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap bg-canvas px-3 text-[11px] text-muted"
    >
      <span className="flex min-w-0 items-center overflow-hidden">
        <button
          type="button"
          className="flex min-w-0 max-w-56 items-center gap-1.5 rounded px-1 hover:bg-surface-raised hover:text-foreground"
          aria-label="Switch branch"
          data-testid="status-bar-branch"
          onClick={() => useUi.getState().setBranchSwitcherOpen(true)}
        >
          <GitBranch className="size-3 shrink-0" />
          <span className="select-none truncate font-mono">{branch ?? '—'}</span>
        </button>
        {showDivergence && (
          <Hint
            label={
              unpublished
                ? 'Not published — no upstream. Push from the toolbar to publish.'
                : !remotes.length
                  ? 'Add a remote before fetching'
                  : busy
                    ? `Busy: ${busy}`
                    : `${ahead} ahead · ${behind} behind · Fetch`
            }
          >
            <button
              type="button"
              className={cn(
                'flex shrink-0 items-center gap-0.5 rounded px-1',
                unpublished
                  ? 'text-primary disabled:opacity-100'
                  : 'hover:bg-surface-raised hover:text-foreground disabled:opacity-50',
              )}
              disabled={unpublished || !remotes.length || !!busy}
              aria-label={
                unpublished
                  ? 'Not published — no upstream'
                  : remotes.length
                    ? `${ahead} ahead, ${behind} behind. Fetch`
                    : `${ahead} ahead, ${behind} behind`
              }
              data-testid="status-bar-divergence"
              onClick={() => {
                const path = repo?.path;
                if (!path || unpublished || !remotes.length || busy) return;
                void fetchOperation({
                  path,
                  branches,
                  remotes,
                  source: 'status-bar',
                });
              }}
            >
              {!unpublished && (
                <RefreshCw className={cn('size-3', busy === 'Fetch' && 'animate-spin')} />
              )}
              <span className={cn('select-none', !unpublished && 'tabular-nums')}>
                {unpublished ? 'Not published' : `${capCount(ahead)}↑ ${capCount(behind)}↓`}
              </span>
            </button>
          </Hint>
        )}
        {lastFetchedAt != null && (
          <Hint
            triggerClassName="shrink-0 max-[1100px]:hidden"
            label={
              fetchPeriod
                ? `${formatDate(lastFetchedAt)} · ${fetchPeriod}`
                : formatDate(lastFetchedAt)
            }
          >
            <button
              type="button"
              className="flex shrink-0 select-none items-center rounded px-1 hover:bg-surface-raised hover:text-foreground"
              aria-label={
                fetchPeriod
                  ? `Fetched ${timeAgo(lastFetchedAt)}. ${fetchPeriod}`
                  : `Fetched ${timeAgo(lastFetchedAt)}`
              }
              data-testid="status-bar-fetched"
              onClick={() => openDialog('settings', 'git')}
            >
              Fetched {timeAgo(lastFetchedAt)}
            </button>
          </Hint>
        )}
      </span>
      <span
        className={cn(
          'flex shrink-0 select-none items-center gap-1.5',
          changes > 0 && 'text-primary',
        )}
      >
        {changes > 0 ? <Pencil className="size-3" /> : <Check className="size-3 text-success" />}
        {changes > 0 ? `${changes} change${changes === 1 ? '' : 's'}` : 'Clean'}
      </span>
      {prUrl && (
        <Hint
          triggerClassName="shrink-0 max-[950px]:hidden"
          label={
            createInApp
              ? `Create a ${prNoun} for ${repo?.headBranch} without leaving AngKorGit`
              : `Open a pre-filled pull request page for ${repo?.headBranch}`
          }
        >
          <button
            type="button"
            className="flex select-none items-center gap-1 rounded px-1 hover:bg-surface-raised hover:text-foreground"
            onClick={() =>
              createInApp ? openDialog('createPullRequest') : void openExternal(prUrl)
            }
          >
            <GitPullRequest className="size-3" />
            Create {prNoun}
          </button>
        </Hint>
      )}

      <span className="flex-1" />

      <Hint
        triggerClassName="shrink-0"
        label={workspaceLayout === 'standard' ? 'Reset layout' : 'Standard layout'}
      >
        <button
          type="button"
          className={cn(
            'flex size-5 select-none items-center justify-center rounded hover:bg-surface-raised hover:text-foreground',
            workspaceLayout === 'standard' && 'text-primary',
          )}
          aria-label="Standard layout"
          aria-pressed={workspaceLayout === 'standard'}
          onClick={() => setWorkspaceLayout('standard')}
        >
          <Columns3 className="size-3" />
        </button>
      </Hint>
      <Hint
        triggerClassName="shrink-0"
        label={workspaceLayout === 'preview' ? 'Reset layout' : 'Preview layout'}
      >
        <button
          type="button"
          className={cn(
            'flex size-5 select-none items-center justify-center rounded hover:bg-surface-raised hover:text-foreground',
            workspaceLayout === 'preview' && 'text-primary',
          )}
          aria-label="Preview layout"
          aria-pressed={workspaceLayout === 'preview'}
          onClick={() => setWorkspaceLayout('preview')}
        >
          <PanelsRightBottom className="size-3" />
        </button>
      </Hint>
      <Hint
        triggerClassName="shrink-0"
        label={workspaceLayout === 'desktop' ? 'Reset layout' : 'Desktop layout'}
      >
        <button
          type="button"
          className={cn(
            'flex size-5 select-none items-center justify-center rounded hover:bg-surface-raised hover:text-foreground',
            workspaceLayout === 'desktop' && 'text-primary',
          )}
          aria-label="Desktop layout"
          aria-pressed={workspaceLayout === 'desktop'}
          onClick={() => {
            const prev = useUi.getState().workspaceLayout;
            setWorkspaceLayout('desktop');
            if (prev !== 'desktop') switchDesktopSurface('changes');
          }}
        >
          <PanelLeft className="size-3" />
        </button>
      </Hint>

      {aiConfigured && (
        <Hint
          triggerClassName="shrink-0 max-[850px]:hidden"
          label={aiLastUsedAt ? `Last used ${formatDate(aiLastUsedAt)}` : 'Open AI settings'}
        >
          <button
            type="button"
            className="flex select-none items-center gap-1.5 rounded px-1 hover:bg-surface-raised hover:text-foreground"
            aria-label={
              aiReachable === 'ok'
                ? `AI reachable${aiLastUsedAt ? `, last used ${timeAgo(aiLastUsedAt)}` : ''}`
                : aiReachable === 'fail'
                  ? `AI not reachable${aiLastUsedAt ? `, last used ${timeAgo(aiLastUsedAt)}` : ''}`
                  : 'AI connection not tested'
            }
            onClick={() => openDialog('settings', 'ai')}
          >
            <span
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                aiReachable === 'ok' && 'bg-success',
                aiReachable === 'fail' && 'bg-danger',
                aiReachable === 'unknown' && 'bg-border',
              )}
            />
            <Sparkles className="size-3 shrink-0" />
            {aiReachable === 'ok' && aiLastUsedAt
              ? timeAgo(aiLastUsedAt)
              : aiReachable === 'fail'
                ? 'Not reachable'
                : 'Not tested'}
          </button>
        </Hint>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex shrink-0 select-none items-center gap-1 rounded px-1 hover:bg-surface-raised hover:text-foreground"
            aria-label="UI zoom"
          >
            <ZoomIn className="size-3" />
            {Math.round(zoom * 100)}%
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top">
          {ZOOM_LEVELS.map((level) => (
            <DropdownMenuItem key={level} onClick={() => setZoom(level / 100)}>
              <Check className={cn('size-3.5', Math.round(zoom * 100) !== level && 'invisible')} />
              {level}%
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Hint label="Check for updates" triggerClassName="shrink-0 max-[720px]:hidden">
        <button
          type="button"
          className="select-none rounded px-1 hover:bg-surface-raised hover:text-foreground"
          onClick={() => {
            toast.loading('Checking for updates…', { id: 'updater' });
            void import('@/features/updater/check')
              .then(({ checkForUpdates }) => checkForUpdates({ silent: false }))
              .finally(() => toast.dismiss('updater'));
          }}
        >
          {version ? `v${version} · ${__GIT_HASH__}` : 'AngKorGit'}
        </button>
      </Hint>
      <Hint
        label={
          <span className="flex items-center gap-1">
            Settings <Kbd>{modKey()}</Kbd>
            <Kbd>,</Kbd>
          </span>
        }
      >
        <button
          type="button"
          className="flex size-5 shrink-0 select-none items-center justify-center rounded hover:bg-surface-raised hover:text-foreground"
          aria-label="Settings"
          onClick={() => openDialog('settings')}
        >
          <Settings className="size-3" />
        </button>
      </Hint>
    </footer>
  );
}
