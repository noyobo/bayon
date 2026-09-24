import type { RecentRepository } from '@bayon/core';
import { cn, InputClearButton, menuItemClass, Spinner } from '@bayon/design-system';
import { PopoverContent } from '@bayon/design-system/popover';
import { Command } from 'cmdk';
import { AlertTriangle, Check, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ipc } from '@/core/ipc';
import { RepoMark } from './RepoMark';
import { ScrollView } from './ScrollView';

function shortenHome(path: string): string {
  return path.replace(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Z]:\\Users\\[^\\]+)(?=[/\\]|$)/, '~');
}

export function SwitchRepositoryMenu({
  recents,
  currentPath,
  opening,
  onSelect,
}: {
  recents: readonly RecentRepository[];
  currentPath: string;
  opening: string | null;
  onSelect: (path: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState<Set<string>>(new Set());

  useEffect(() => {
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
  }, [recents]);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = (
    normalizedQuery
      ? recents.filter(
          (recent) =>
            recent.name.toLowerCase().includes(normalizedQuery) ||
            recent.path.toLowerCase().includes(normalizedQuery),
        )
      : recents
  ).slice(0, 20);

  return (
    <PopoverContent
      align="start"
      side="bottom"
      className="flex w-80 flex-col overflow-hidden p-0"
      data-title-bar-repository-menu=""
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <Command shouldFilter={false} label="Switch repository" className="flex min-h-0 flex-col">
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Filter repositories…"
              aria-label="Filter repositories"
              className={cn(
                'h-7 w-full rounded-shape border border-field-border bg-field-bg pl-8 text-xs text-foreground shadow-raised outline-none placeholder:text-faint',
                query && 'pr-7',
              )}
            />
            {query ? (
              <InputClearButton
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                onClick={() => setQuery('')}
              />
            ) : null}
          </div>
        </div>
        <ScrollView topFlush className="max-h-72">
          <Command.List className="p-[var(--menu-pad)]">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-faint">
                No repositories match “{query.trim()}”.
              </div>
            ) : (
              filtered.map((recent) => {
                const current = recent.path === currentPath;
                const gone = missing.has(recent.path);
                return (
                  <Command.Item
                    key={recent.path}
                    value={recent.path}
                    disabled={gone}
                    aria-label={`${recent.name}, ${recent.path}${gone ? ', folder missing' : ''}`}
                    onSelect={() => onSelect(recent.path)}
                    className={menuItemClass}
                  >
                    <Check className={cn('shrink-0 text-primary', !current && 'invisible')} />
                    <RepoMark name={recent.name} size={22} faded={gone} />
                    <span className="min-w-0 flex-1" aria-hidden>
                      <span className="block truncate">{recent.name}</span>
                      <span className="block truncate font-mono text-[10px] text-faint">
                        {shortenHome(recent.path)}
                      </span>
                    </span>
                    {opening === recent.path && <Spinner className="shrink-0 text-primary" />}
                    {gone && <AlertTriangle className="shrink-0 text-danger" />}
                  </Command.Item>
                );
              })
            )}
          </Command.List>
        </ScrollView>
      </Command>
    </PopoverContent>
  );
}
