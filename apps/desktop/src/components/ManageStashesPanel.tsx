import type { StashInfo } from '@angkorgit/core';
import { Command } from 'cmdk';
import { Archive, ArchiveRestore, ArchiveX, GitCommitHorizontal, Play, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { PaletteItem, PaletteShell } from './PaletteShell';

type PanelMode = { kind: 'list' } | { kind: 'stash'; stash: StashInfo };

const itemClass =
  'flex cursor-default select-none items-center gap-3 rounded-md px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-surface-raised';

export function ManageStashesPanel() {
  const repo = useRepo((s) => s.repo);
  const stashes = useRepo((s) => s.stashes);
  const refresh = useRepo((s) => s.refresh);
  const stashesPanelOpen = useUi((s) => s.stashesPanelOpen);
  const setStashesPanelOpen = useUi((s) => s.setStashesPanelOpen);
  const openDialog = useUi((s) => s.openDialog);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<PanelMode>({ kind: 'list' });

  useEffect(() => {
    if (stashesPanelOpen) {
      setQuery('');
      setMode({ kind: 'list' });
    }
  }, [stashesPanelOpen]);

  const q = query.trim().toLowerCase();
  const filtered = q ? stashes.filter((s) => s.message.toLowerCase().includes(q)) : stashes;

  const close = () => setStashesPanelOpen(false);
  const back = () => {
    setMode({ kind: 'list' });
    setQuery('');
  };

  const run = async (label: string, op: () => Promise<unknown>) => {
    if (!repo) return;
    try {
      const result = await op();
      toastOutcome(result as { status?: string; message?: string } | undefined, `${label} done`);
      await refresh();
      back();
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'n' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    }
    if (e.key === 'p' && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      e.currentTarget.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
    }
  };

  useEffect(() => {
    if (!stashesPanelOpen || mode.kind !== 'stash') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      back();
    };
    document.addEventListener('keydown', onKey, { capture: true });
    return () => document.removeEventListener('keydown', onKey, { capture: true });
  }, [stashesPanelOpen, mode.kind]);

  return (
    <PaletteShell
      open={stashesPanelOpen}
      onOpenChange={(open) => {
        if (!open) {
          setMode({ kind: 'list' });
          setQuery('');
        }
        setStashesPanelOpen(open);
      }}
      label={mode.kind === 'list' ? 'Manage stashes' : mode.stash.message}
      search={query}
      onSearchChange={setQuery}
      searchPlaceholder={mode.kind === 'list' ? 'Filter stashes…' : 'Filter actions…'}
      shouldFilter={mode.kind === 'stash'}
      headerIcon={<Archive />}
      dataAttribute="data-stashes-panel-open"
      onSearchKeyDown={handleSearchKeyDown}
    >
      {mode.kind === 'list' ? (
        <>
          <Command.Group heading="Actions">
            <PaletteItem
              icon={<Archive />}
              label="Stash changes…"
              onSelect={() => {
                close();
                openDialog('createStash');
              }}
            />
          </Command.Group>
          {filtered.length === 0 && stashes.length === 0 ? (
            <div className="py-8 text-center text-sm text-faint">
              <p>Nothing stashed</p>
            </div>
          ) : filtered.length === 0 ? (
            <Command.Empty className="py-8 text-center text-sm text-faint">
              No stashes match "{query.trim()}".
            </Command.Empty>
          ) : (
            <Command.Group heading={`Stashes · ${filtered.length}`}>
              {filtered.map((stash) => (
                <Command.Item
                  key={stash.oid}
                  value={stash.message}
                  onSelect={() => {
                    setMode({ kind: 'stash', stash });
                    setQuery('');
                  }}
                  className={itemClass}
                >
                  <Archive className="size-3.5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate">{stash.message}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </>
      ) : (
        <Command.Group heading={mode.stash.message}>
          <PaletteItem
            icon={<GitCommitHorizontal />}
            label="Show on graph"
            onSelect={() => {
              useGraph.getState().select(mode.stash.oid);
              close();
            }}
          />
          <PaletteItem
            icon={<Play />}
            label="Apply stash"
            onSelect={() => {
              if (!repo) return;
              void run('Apply stash', () => ipc.stashApply(repo.path, mode.stash.index));
            }}
          />
          <PaletteItem
            icon={<Undo2 />}
            label="Pop stash"
            onSelect={() => {
              if (!repo) return;
              void run('Pop stash', () => ipc.stashPop(repo.path, mode.stash.index));
            }}
          />
          <PaletteItem
            icon={<ArchiveX />}
            label="Drop stash"
            onSelect={() => {
              if (!repo) return;
              void run('Drop stash', () => ipc.stashDrop(repo.path, mode.stash.index));
            }}
          />
          <PaletteItem icon={<ArchiveRestore />} label="← Back to stashes" onSelect={back} />
        </Command.Group>
      )}
    </PaletteShell>
  );
}
