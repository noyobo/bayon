import type { WorktreeInfo } from '@angkorgit/core';
import { cn } from '@angkorgit/design-system';
import { Command } from 'cmdk';
import {
  AlertTriangle,
  Check,
  Copy,
  Eraser,
  FolderOpen,
  FolderTree,
  FolderMinus,
  FolderPlus,
  Home,
  Lock,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { ipc } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { isMac } from '@/shared/utils';
import { PaletteItem, PaletteShell } from './PaletteShell';

type PanelMode = { kind: 'list' } | { kind: 'worktree'; worktree: WorktreeInfo };

const itemClass =
  'flex cursor-default select-none items-center gap-3 rounded-md px-2.5 py-2.5 text-sm text-foreground data-[selected=true]:bg-surface-raised';

export function ManageWorktreesPanel() {
  const repo = useRepo((s) => s.repo);
  const worktrees = useRepo((s) => s.worktrees);
  const status = useRepo((s) => s.status);
  const refresh = useRepo((s) => s.refresh);
  const worktreesPanelOpen = useUi((s) => s.worktreesPanelOpen);
  const setWorktreesPanelOpen = useUi((s) => s.setWorktreesPanelOpen);
  const openDialog = useUi((s) => s.openDialog);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<PanelMode>({ kind: 'list' });

  useEffect(() => {
    if (worktreesPanelOpen) {
      setQuery('');
      setMode({ kind: 'list' });
    }
  }, [worktreesPanelOpen]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? worktrees.filter(
        (w) =>
          w.name.toLowerCase().includes(q) || (w.branch ?? '').toLowerCase().includes(q),
      )
    : worktrees;

  const close = () => setWorktreesPanelOpen(false);
  const back = () => {
    setMode({ kind: 'list' });
    setQuery('');
  };

  const worktreeDirty = (wt: WorktreeInfo) =>
    wt.isCurrent ? (status?.files.length ?? 0) > 0 : wt.isDirty === true;

  const run = async (label: string, op: () => Promise<unknown>) => {
    if (!repo) return;
    try {
      const result = await op();
      toastOutcome(result as { status?: string; message?: string } | undefined, `${label} done`);
      await refresh();
      await useGraph.getState().reload(repo.path);
      back();
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    }
  };

  const openWorktree = (wt: WorktreeInfo) => {
    if (wt.isCurrent || wt.isMissing) return;
    close();
    void useRepo
      .getState()
      .open(wt.path)
      .catch((error) =>
        toast.error(
          `Could not open ${wt.name}: ${(error as { message?: string }).message ?? error}`,
        ),
      );
  };

  const removeWorktree = async (wt: WorktreeInfo) => {
    if (!repo || wt.isMain) return;
    const path = repo.path;
    if (wt.isMissing) {
      await run(`Forget ${wt.name}`, () => ipc.worktreeRemove(path, wt.name, false));
      return;
    }
    const dirty = worktreeDirty(wt);
    const branchNote = wt.branch
      ? ` The branch ${wt.branch} and its commits stay in the repository.`
      : ' Commits stay in the repository.';
    const ok = await confirmDialog({
      title: `Remove worktree "${wt.name}"?`,
      description: dirty
        ? `This folder has uncommitted changes. Removing it deletes the folder and everything in it.${branchNote}`
        : `The folder is deleted.${branchNote}`,
      path: wt.path,
      confirmLabel: dirty ? 'Delete changes and remove' : 'Remove worktree',
      destructive: true,
    });
    if (!ok) return;
    if (!wt.isCurrent) {
      await run(`Remove worktree ${wt.name}`, () => ipc.worktreeRemove(path, wt.name, dirty));
      return;
    }
    const main = worktrees.find((w) => w.isMain);
    if (!main) return;
    try {
      await useRepo.getState().open(main.path);
    } catch (error) {
      toast.error(
        `Could not switch to ${main.name}: ${(error as { message?: string }).message ?? error}`,
      );
      return;
    }
    useUi.getState().closeRepoTab(wt.path);
    killTerminalSession(wt.path);
    try {
      await ipc.worktreeRemove(main.path, wt.name, dirty);
      toast.success(`Removed worktree ${wt.name}`);
      await useRepo.getState().refresh();
      await useGraph.getState().reload(main.path);
      close();
    } catch (error) {
      toast.error(`Remove worktree failed: ${(error as { message?: string }).message ?? error}`);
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
    if (!worktreesPanelOpen || mode.kind !== 'worktree') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      back();
    };
    document.addEventListener('keydown', onKey, { capture: true });
    return () => document.removeEventListener('keydown', onKey, { capture: true });
  }, [worktreesPanelOpen, mode.kind]);

  const missing = worktrees.some((w) => w.isMissing);

  return (
    <PaletteShell
      open={worktreesPanelOpen}
      onOpenChange={(open) => {
        if (!open) {
          setMode({ kind: 'list' });
          setQuery('');
        }
        setWorktreesPanelOpen(open);
      }}
      label={mode.kind === 'list' ? 'Manage worktrees' : mode.worktree.name}
      search={query}
      onSearchChange={setQuery}
      searchPlaceholder={mode.kind === 'list' ? 'Filter worktrees…' : 'Filter actions…'}
      shouldFilter={mode.kind === 'worktree'}
      headerIcon={<FolderTree />}
      dataAttribute="data-worktrees-panel-open"
      onSearchKeyDown={handleSearchKeyDown}
    >
      {mode.kind === 'list' ? (
        <>
          <Command.Group heading="Actions">
            <PaletteItem
              icon={<FolderPlus />}
              label="New worktree…"
              onSelect={() => {
                close();
                openDialog('createWorktree');
              }}
            />
            {missing && repo && (
              <PaletteItem
                icon={<Eraser />}
                label="Prune missing worktrees"
                onSelect={() =>
                  void run('Prune worktrees', () => ipc.worktreePrune(repo.path))
                }
              />
            )}
          </Command.Group>
          {filtered.length === 0 && worktrees.length === 0 ? (
            <div className="py-8 text-center text-sm text-faint">
              <p>No worktrees</p>
            </div>
          ) : filtered.length === 0 ? (
            <Command.Empty className="py-8 text-center text-sm text-faint">
              No worktrees match "{query.trim()}".
            </Command.Empty>
          ) : (
            <Command.Group heading={`Worktrees · ${filtered.length}`}>
              {filtered.map((wt) => {
                const dirty = worktreeDirty(wt);
                const subtitle = wt.isMissing
                  ? 'folder missing'
                  : wt.isDetached
                    ? `detached @ ${wt.headOid?.slice(0, 8) ?? '?'}`
                    : (wt.branch ?? 'no branch');
                return (
                  <Command.Item
                    key={wt.path}
                    value={`${wt.name} ${wt.branch ?? ''}`}
                    onSelect={() => {
                      setMode({ kind: 'worktree', worktree: wt });
                      setQuery('');
                    }}
                    className={itemClass}
                  >
                    <Check className={cn('size-3.5 shrink-0', !wt.isCurrent && 'invisible')} />
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="min-w-0 truncate">{wt.name}</span>
                        {wt.isMain && <Home className="size-3 shrink-0 text-faint" />}
                        {wt.isLocked && <Lock className="size-3 shrink-0 text-faint" />}
                        {wt.isMissing ? (
                          <AlertTriangle className="size-3 shrink-0 text-danger" />
                        ) : dirty ? (
                          <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                        ) : null}
                      </span>
                      <span className="truncate font-mono text-[10px] text-faint">{subtitle}</span>
                    </span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}
        </>
      ) : (
        <Command.Group heading={mode.worktree.path}>
          <PaletteItem
            icon={<FolderTree />}
            label={mode.worktree.isCurrent ? 'Open in this tab' : 'Switch to this worktree'}
            disabled={mode.worktree.isCurrent || mode.worktree.isMissing}
            onSelect={() => openWorktree(mode.worktree)}
          />
          <PaletteItem
            icon={<FolderOpen />}
            label={isMac ? 'Reveal in Finder' : 'Show in file manager'}
            disabled={mode.worktree.isMissing}
            onSelect={() => void ipc.revealPath(mode.worktree.path)}
          />
          <PaletteItem
            icon={<Copy />}
            label="Copy path"
            onSelect={() => {
              void navigator.clipboard.writeText(mode.worktree.path);
              toast.success('Path copied');
            }}
          />
          {!mode.worktree.isMain && (
            <PaletteItem
              icon={mode.worktree.isMissing ? <Eraser /> : <FolderMinus />}
              label={
                mode.worktree.isMissing ? 'Forget missing worktree' : 'Remove worktree…'
              }
              onSelect={() => void removeWorktree(mode.worktree)}
            />
          )}
          <PaletteItem icon={<FolderTree />} label="← Back to worktrees" onSelect={back} />
        </Command.Group>
      )}
    </PaletteShell>
  );
}
