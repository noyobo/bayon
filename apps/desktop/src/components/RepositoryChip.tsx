import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  SearchInput,
  Spinner,
} from '@angkorgit/design-system';
import { AlertTriangle, Check, ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { RepoMark } from './RepoMark';

function shortenHome(path: string): string {
  return path.replace(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Z]:\\Users\\[^\\]+)(?=[/\\]|$)/, '~');
}

export function RepositoryChip() {
  const repo = useRepo((s) => s.repo);
  const recents = useRepo((s) => s.recents);
  const opening = useRepo((s) => s.opening);
  const busy = useRepo((s) => s.busy);
  const openRepository = useRepo((s) => s.open);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setQuery('');
    let cancelled = false;
    void ipc
      .pathsExist(recents.map((recent) => recent.path))
      .then((exists) => {
        if (!cancelled) {
          setMissing(
            new Set(recents.filter((_, index) => !exists[index]).map((recent) => recent.path)),
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, recents]);

  if (!repo) return null;

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? recents.filter(
        (recent) =>
          recent.name.toLowerCase().includes(normalizedQuery) ||
          recent.path.toLowerCase().includes(normalizedQuery),
      )
    : recents;

  const selectRepository = async (path: string) => {
    if (path === repo.path) {
      setOpen(false);
      return;
    }
    setOpen(false);
    try {
      await openRepository(path, { replacePath: repo.path });
      killTerminalSession(repo.path);
    } catch (error) {
      toast.error(`Could not open repository: ${(error as { message?: string }).message ?? error}`);
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <Hint label="Switch repository">
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              'no-drag mx-1 flex h-8 items-center gap-2 rounded-md px-1.5 text-left transition-colors hover:bg-surface-raised',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60',
              open && 'bg-surface-raised',
            )}
            disabled={!!busy || opening !== null}
            onClick={() => void logger.click('repo-switcher', 'toolbar-button')}
            aria-label="Switch repository"
            data-testid="title-bar-repository-chip"
          >
            <RepoMark name={repo.name} size={22} />
            <span className="max-w-44 select-none truncate text-sm font-semibold leading-tight text-foreground">
              {repo.name}
            </span>
            <ChevronDown className="size-3 shrink-0 text-faint" />
          </button>
        </DropdownMenuTrigger>
      </Hint>

      <DropdownMenuContent
        align="start"
        side="bottom"
        compact
        className="flex w-80 max-h-none flex-col overflow-hidden overflow-y-hidden p-0"
        data-title-bar-repository-menu={open || undefined}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <div
          className="border-b border-border p-2"
          onKeyDown={(event) => {
            if (
              event.key !== 'ArrowDown' &&
              event.key !== 'ArrowUp' &&
              event.key !== 'Enter' &&
              event.key !== 'Tab'
            ) {
              event.stopPropagation();
            }
          }}
        >
          <SearchInput
            autoFocus
            value={query}
            onChange={setQuery}
            placeholder="Filter repositories…"
            aria-label="Filter repositories"
            onClose={() => setOpen(false)}
          />
        </div>

        <div className="max-h-72 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-faint">
              No repositories match “{query.trim()}”.
            </div>
          ) : (
            filtered.slice(0, 20).map((recent) => {
              const current = recent.path === repo.path;
              const gone = missing.has(recent.path);
              return (
                <DropdownMenuItem
                  key={recent.path}
                  disabled={gone}
                  aria-label={`${recent.name}, ${recent.path}${gone ? ', folder missing' : ''}`}
                  onClick={() => void selectRepository(recent.path)}
                >
                  <Check
                    className={cn('size-3.5 shrink-0 text-primary', !current && 'invisible')}
                  />
                  <RepoMark name={recent.name} size={22} faded={gone} />
                  <span className="min-w-0 flex-1" aria-hidden>
                    <span className="block truncate">{recent.name}</span>
                    <span className="block truncate font-mono text-[10px] text-faint">
                      {shortenHome(recent.path)}
                    </span>
                  </span>
                  {opening === recent.path && (
                    <Spinner className="size-3.5 shrink-0 text-primary" />
                  )}
                  {gone && <AlertTriangle className="size-3.5 shrink-0 text-danger" />}
                </DropdownMenuItem>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
