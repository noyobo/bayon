import type { RecentRepository } from '@bayon/core';
import {
  Button,
  ContextMenu,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSubject,
  Hint,
  Logo,
  SearchInput,
  Spinner,
} from '@bayon/design-system';
import {
  AlertTriangle,
  Clock,
  Copy,
  FolderGit2,
  FolderOpen,
  MoreHorizontal,
  Settings,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useNav } from '@/app/nav';
import { RelativeTime } from '@/components/RelativeTime';
import { RepoMark } from '@/components/RepoMark';
import { appVersion, ipc, pickDirectory, startWindowDrag } from '@/core/ipc';
import { SettingEmpty } from '@/features/settings/SettingCard';
import { SettingsDialog } from '@/features/settings/SettingsDialog';
import { useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { useListFocus } from '@/shared/useListFocus';
import { isMac } from '@/shared/utils';
import { CloneDialog } from './CloneDialog';
import { searchRecentRepositories } from './searchRecentRepositories';
import { useRepo } from './store';

function shortenHome(path: string): string {
  return path.replace(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Z]:\\Users\\[^\\]+)(?=[/\\]|$)/, '~');
}

export function WelcomePage() {
  const navigate = useNav((s) => s.go);
  const recents = useRepo((s) => s.recents);
  const open = useRepo((s) => s.open);
  const opening = useRepo((s) => s.opening);
  const loadRecents = useRepo((s) => s.loadRecents);
  const openDialog = useUi((s) => s.openDialog);
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; repo: RecentRepository } | null>(null);
  const [version, setVersion] = useState('');

  useEffect(() => {
    void appVersion()
      .then(setVersion)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (recents.length === 0) {
      setMissing(new Set());
      return;
    }
    let cancelled = false;
    void ipc
      .pathsExist(recents.map((r) => r.path))
      .then((flags) => {
        if (cancelled) return;
        setMissing(new Set(recents.filter((_, i) => !flags[i]).map((r) => r.path)));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [recents]);

  const filtered = searchRecentRepositories(recents, query);

  const openRepository = async (path: string) => {
    if (useRepo.getState().opening !== null) return;
    if (missing.has(path)) {
      toast.error(
        'This folder no longer exists. Remove it from recents or open it from its new location.',
      );
      return;
    }
    try {
      await open(path);
      if (useRepo.getState().repo?.path !== path) return;
      navigate('/repo');
    } catch (error) {
      toast.error(`Could not open repository: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const browse = async () => {
    const dir = await pickDirectory('Open a Git repository');
    if (dir) await openRepository(dir);
  };

  const removeRecent = async (path: string) => {
    await ipc.removeRecent(path);
    await loadRecents();
  };

  const listFocus = useListFocus({
    items: filtered,
    open: true,
    onSelect: (repo) => void openRepository(repo.path),
  });

  const openMenuAt = (x: number, y: number, repo: RecentRepository) => setMenu({ x, y, repo });

  return (
    <div className="relative flex h-full min-h-0 flex-col p-4 pt-12 sm:px-6 sm:pb-5">
      {isMac && (
        <div
          data-tauri-drag-region
          className="absolute left-0 right-0 top-0 h-[38px] bg-transparent"
          onPointerDown={startWindowDrag}
        />
      )}
      <div className="no-drag relative flex min-h-0 w-full flex-1 flex-col">
        <div className="mb-4 flex shrink-0 items-center gap-3">
          <div className="text-foreground">
            <Logo size={40} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Bayon</h1>
            <p className="text-sm text-muted">Git, without the rest.</p>
          </div>
          <div className="ml-auto">
            <Hint label="Settings">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openDialog('settings')}
                aria-label="Settings"
              >
                <Settings />
              </Button>
            </Hint>
          </div>
        </div>

        <div className="mb-4 grid shrink-0 grid-cols-2 gap-3">
          <button
            onClick={browse}
            className="group flex items-center gap-3 rounded-shape-lg border border-border bg-surface p-3 text-left shadow-soft transition-colors hover:border-accent-50 hover:bg-surface-raised"
          >
            <span className="rounded-shape-lg bg-plate p-2.5 text-primary">
              <FolderOpen className="size-5" />
            </span>
            <span>
              <span className="block font-medium">Open repository</span>
              <span className="block text-xs text-muted">Browse for a local folder</span>
            </span>
          </button>
          <button
            onClick={() => openDialog('clone')}
            className="group flex items-center gap-3 rounded-shape-lg border border-border bg-surface p-3 text-left shadow-soft transition-colors hover:border-accent-50 hover:bg-surface-raised"
          >
            <span className="rounded-shape-lg bg-info-wash p-2.5 text-info">
              <FolderGit2 className="size-5" />
            </span>
            <span>
              <span className="block font-medium">Clone repository</span>
              <span className="block text-xs text-muted">From a remote URL</span>
            </span>
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col rounded-shape-lg border border-border bg-surface shadow-soft">
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-3">
            <Clock className="size-4 text-muted" />
            <span className="text-sm font-medium">Recent repositories</span>
            {recents.length > 0 && <span className="text-xs text-faint">{recents.length}</span>}
            {recents.length > 0 && (
              <SearchInput
                ref={listFocus.inputRef}
                autoFocus
                value={query}
                onChange={setQuery}
                onKeyDown={listFocus.handleInputKeyDown}
                placeholder="Search, ↑↓⇥ to choose, ⏎ to open"
                aria-label="Search recent repositories"
                className="w-full sm:ml-auto sm:w-80"
              />
            )}
          </div>
          <div
            ref={listFocus.listRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
          >
            {recents.length === 0 ? (
              <SettingEmpty
                icon={<FolderGit2 className="size-4" />}
                title="No repositories yet"
                description="Open a folder that already has a .git directory, or clone one from a URL. Everything you open shows up here."
                action={
                  <span className="flex gap-2">
                    <Button variant="secondary" size="sm" onClick={browse}>
                      <FolderOpen className="size-3.5" /> Open
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => openDialog('clone')}>
                      <FolderGit2 className="size-3.5" /> Clone
                    </Button>
                  </span>
                }
              />
            ) : filtered.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-faint">
                No repositories match “{query.trim()}”.
              </p>
            ) : (
              filtered.map((repo, index) => {
                const gone = missing.has(repo.path);
                const active = index === listFocus.activeIndex;
                const itemProps = listFocus.getItemProps(index);
                return (
                  <div
                    key={repo.path}
                    data-testid="recent-repo"
                    data-path={repo.path}
                    aria-current={active || undefined}
                    className={cn(
                      'group flex items-center gap-3 rounded-shape px-2.5 py-2 transition-colors',
                      gone ? 'cursor-default' : 'cursor-pointer hover:bg-list-hover',
                      active && 'bg-surface-raised ring-1 ring-inset ring-focus-soft',
                    )}
                    {...itemProps}
                    onClick={() => void openRepository(repo.path)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openMenuAt(e.clientX, e.clientY, repo);
                    }}
                  >
                    <RepoMark name={repo.name} size={32} faded={gone} />
                    <span className="flex min-w-0 flex-1 select-none flex-col leading-tight">
                      <span className="flex items-center gap-2">
                        <span
                          className={cn(
                            'truncate text-sm font-medium',
                            gone ? 'text-muted' : 'text-foreground',
                          )}
                        >
                          {repo.name}
                        </span>
                        {gone && (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] text-danger">
                            <AlertTriangle className="size-3" /> folder missing
                          </span>
                        )}
                      </span>
                      <span className="truncate font-mono text-[11px] text-faint" title={repo.path}>
                        {shortenHome(repo.path)}
                      </span>
                    </span>
                    {opening === repo.path ? (
                      <Spinner className="size-3.5 shrink-0 text-primary" />
                    ) : (
                      <RelativeTime
                        time={repo.lastOpenedAt}
                        className="shrink-0 text-xs text-faint"
                      />
                    )}
                    <button
                      type="button"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-shape text-muted opacity-0 hover:bg-surface-raised hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-soft group-hover:opacity-100"
                      aria-label={`${repo.name} actions`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        openMenuAt(rect.left, rect.bottom + 4, repo);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <MoreHorizontal className="size-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <p className="mt-3 flex shrink-0 items-center justify-center gap-2 text-[11px] text-faint">
          <span>
            {__BUILD_VERSION__
              ? `Bayon ${__BUILD_VERSION__}`
              : version
                ? `Bayon v${version}`
                : 'Bayon'}
          </span>
          <span aria-hidden>·</span>
          <button
            type="button"
            className="rounded-shape-sm px-1 py-0.5 hover:text-foreground hover:underline"
            onClick={() =>
              void import('@/features/updater/check').then(({ checkForUpdates }) =>
                checkForUpdates({ silent: false }),
              )
            }
          >
            Check for updates
          </button>
        </p>
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <DropdownMenuSubject className="max-w-72 font-mono">
            {shortenHome(menu.repo.path)}
          </DropdownMenuSubject>
          <DropdownMenuItem
            disabled={missing.has(menu.repo.path)}
            onClick={() => void openRepository(menu.repo.path)}
          >
            <FolderGit2 /> Open
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={missing.has(menu.repo.path)}
            onClick={() => void ipc.revealPath(menu.repo.path)}
          >
            <FolderOpen /> {isMac ? 'Reveal in Finder' : 'Show in file manager'}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              void copyToClipboard(menu.repo.path, 'Path copied');
            }}
          >
            <Copy /> Copy path
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onClick={() => void removeRecent(menu.repo.path)}>
            <X /> Remove from recents
          </DropdownMenuItem>
        </ContextMenu>
      )}

      <CloneDialog onCloned={(path) => void openRepository(path)} />
      <SettingsDialog />
    </div>
  );
}
