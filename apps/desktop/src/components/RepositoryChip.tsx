import { cn, Hint } from '@bayon/design-system';
import { Popover, PopoverTrigger } from '@bayon/design-system/popover';
import { ChevronDown } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { logger } from '@/core/logger';
import { useRepo } from '@/features/repository/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { whenIdle } from '@/shared/idle';
import { RepoMark } from './RepoMark';

const SwitchRepositoryMenu = lazy(() =>
  import('@/components/SwitchRepositoryMenu').then((m) => ({ default: m.SwitchRepositoryMenu })),
);

export function RepositoryChip() {
  const repo = useRepo((s) => s.repo);
  const recents = useRepo((s) => s.recents);
  const opening = useRepo((s) => s.opening);
  const busy = useRepo((s) => s.busy);
  const openRepository = useRepo((s) => s.open);
  const [open, setOpen] = useState(false);

  useEffect(() => whenIdle(() => void import('@/components/SwitchRepositoryMenu'), 800), []);

  if (!repo) return null;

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
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label="Switch repository">
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              'no-drag mx-1 flex h-8 items-center gap-2 rounded-shape px-1.5 text-left transition-colors hover:bg-surface-raised',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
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
        </PopoverTrigger>
      </Hint>
      {open ? (
        <Suspense fallback={null}>
          <SwitchRepositoryMenu
            recents={recents}
            currentPath={repo.path}
            opening={opening}
            onSelect={(path) => void selectRepository(path)}
          />
        </Suspense>
      ) : null}
    </Popover>
  );
}
