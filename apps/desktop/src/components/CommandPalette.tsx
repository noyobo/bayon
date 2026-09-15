import { forgeNoun, pickForgeRemote } from '@angkorgit/core';
import { Kbd, Spinner } from '@angkorgit/design-system';
import { Command, useCommandState } from 'cmdk';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Check,
  Cloud,
  Download,
  FileClock,
  FolderGit2,
  FolderOpen,
  FolderTree,
  GitBranchMinus,
  GitBranchPlus,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  History,
  Home,
  MessageCircleCode,
  MessageCircleReply,
  Moon,
  Palette,
  Redo2,
  RefreshCw,
  Settings,
  SquareTerminal,
  Sun,
  Tag as TagIcon,
  Undo2,
  UserRoundSearch,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { EditorIcon } from '@/components/EditorIcon';
import { ipc, openExternal, pickDirectory } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useCommitDraft } from '@/features/commit/store';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { useUndo } from '@/features/history/store';
import { openDeleteBranches } from '@/features/repository/deleteBranches';
import { fetchAndClearLocalBranches } from '@/features/repository/fetchClear';
import { abortMergeFlow } from '@/features/repository/merge';
import {
  fetchOperation,
  type OperationContext,
  pullOperation,
  pushOperation,
  viewOnRemoteOperation,
} from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { installCliTool } from '@/features/settings/cliTool';
import { isStaleEditor, openInChosenEditor, useEditors } from '@/features/settings/editors';
import {
  applyTheme,
  externalEditorLabel,
  THEMES,
  type Theme,
  useSettings,
} from '@/features/settings/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { currentPullRequestUrl, modKey } from '@/shared/utils';
import { paletteListClass } from './PaletteShell';
import { TagPlus } from './TagPlus';

export function CommandPalette({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const repo = useRepo((s) => s.repo);
  const busy = useRepo((s) => s.busy);
  const branches = useRepo((s) => s.branches);
  const remotes = useRepo((s) => s.remotes);
  const recents = useRepo((s) => s.recents);
  const worktrees = useRepo((s) => s.worktrees);
  const stashes = useRepo((s) => s.stashes);
  const submodules = useRepo((s) => s.submodules);
  const open = useRepo((s) => s.open);
  const paletteOpen = useUi((s) => s.paletteOpen);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const toggleTerminal = useUi((s) => s.toggleTerminal);
  const openDialog = useUi((s) => s.openDialog);
  const theme = useSettings((s) => s.theme);
  const externalEditor = useSettings((s) => s.externalEditor);
  const { editors: installedEditors, loading: editorsLoading } = useEditors();
  const setTheme = useSettings((s) => s.setTheme);
  const zoomIn = useSettings((s) => s.zoomIn);
  const zoomOut = useSettings((s) => s.zoomOut);
  const forgeRepoPath = useForge((s) => s.repoPath);
  const forgeKind = useForge((s) => s.remote?.kind ?? null);
  const forgeAccount = useForge((s) => s.hasAccount);
  const undoStack = useUndo((s) => s.undoStack);
  const redoStack = useUndo((s) => s.redoStack);
  const navigate = useNavigate();

  const path = repo?.path ?? '';
  const repoState = repo?.state ?? 'clean';
  const otherRepos = recents.filter((r) => r.path !== path).slice(0, 8);
  const nextUndo = [...undoStack].reverse().find((e) => e.repoPath === path);
  const nextRedo = [...redoStack].reverse().find((e) => e.repoPath === path);

  const makeContext = (): OperationContext => ({
    path,
    branches,
    remotes,
    source: 'command-palette',
  });

  const [mode, setMode] = useState<
    'commands' | 'fileHistory' | 'blame' | 'theme' | 'showOnGraph' | 'merge'
  >('commands');
  const [search, setSearch] = useState('');
  const themeOrigin = useRef<Theme | null>(null);
  const themeCommitted = useRef(false);
  const [files, setFiles] = useState<string[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState(false);
  const filesRequest = useRef(0);

  const abandonThemePreview = () => {
    if (!themeCommitted.current && themeOrigin.current) applyTheme(themeOrigin.current);
    themeCommitted.current = false;
    themeOrigin.current = null;
  };

  useEffect(() => {
    if (paletteOpen) {
      setMode('commands');
      setSearch('');
      return;
    }
    if (!themeCommitted.current && themeOrigin.current) applyTheme(themeOrigin.current);
    themeCommitted.current = false;
    themeOrigin.current = null;
  }, [paletteOpen]);

  const enterThemeMode = () => {
    themeOrigin.current = useSettings.getState().theme;
    themeCommitted.current = false;
    setMode('theme');
    setSearch('');
  };

  const enterRefPicker = (picker: 'showOnGraph' | 'merge') => {
    setMode(picker);
    setSearch('');
  };

  const enterFilePicker = (picker: 'fileHistory' | 'blame') => {
    setMode(picker);
    setSearch('');
    setFiles([]);
    setFilesError(false);
    setFilesLoading(true);
    const token = ++filesRequest.current;
    void ipc
      .repoFiles(path)
      .then((list) => {
        if (filesRequest.current !== token) return;
        setFiles(list);
        setFilesLoading(false);
      })
      .catch((error) => {
        if (filesRequest.current !== token) return;
        setFiles([]);
        setFilesError(true);
        setFilesLoading(false);
        toast.error(
          `${picker === 'blame' ? 'Blame' : 'File history'} failed: ${(error as { message?: string }).message ?? error}`,
        );
      });
  };

  const fileQ = search.trim().toLowerCase();
  const visibleFiles =
    mode !== 'fileHistory'
      ? []
      : (fileQ ? files.filter((f) => f.toLowerCase().includes(fileQ)) : files).slice(0, 50);

  const pickerBranches =
    mode !== 'showOnGraph' && mode !== 'merge'
      ? []
      : branches.filter((b) => {
          if (mode === 'merge' && !b.isRemote && (b.isHead || b.name === repo?.headBranch)) {
            return false;
          }
          return true;
        });
  const themeChoices =
    mode !== 'theme'
      ? []
      : [...THEMES].sort((a, b) => Number(b.id === theme) - Number(a.id === theme));

  const close = () => setPaletteOpen(false);

  const run = (label: string, op: () => Promise<unknown>) => {
    void logger.click(label, 'command-palette');
    close();
    void (async () => {
      try {
        const result = (await op()) as { status?: string; message?: string } | undefined;
        toastOutcome(result, `${label} done`);
        await onRefresh();
      } catch (error) {
        toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
      }
    })();
  };

  const runHistory = (direction: 'undo' | 'redo') => {
    void logger.click(direction, 'command-palette');
    close();
    const fn = direction === 'undo' ? useUndo.getState().undo : useUndo.getState().redo;
    void fn(path).then((ok) => {
      if (ok) void onRefresh();
    });
  };

  const openRepository = () => {
    close();
    void (async () => {
      const dir = await pickDirectory('Open a Git repository');
      if (!dir || dir === path) return;
      await open(dir);
    })().catch((error) =>
      toast.error(`Could not open: ${(error as { message?: string }).message ?? error}`),
    );
  };

  const continueRebase = () => {
    void logger.click('continue-rebase', 'command-palette');
    close();
    void (async () => {
      try {
        const outcome = await ipc.rebaseContinue(path);
        toastOutcome(outcome, 'Rebase continued');
      } catch (error) {
        toast.error(`Continue failed: ${(error as { message?: string }).message ?? error}`);
      }
      await onRefresh();
    })();
  };

  const abortRebase = () => {
    void logger.click('abort-rebase', 'command-palette');
    close();
    void (async () => {
      const ok = await confirmDialog({
        title: 'Abort rebase?',
        description:
          'This rewinds the branch to where it was before the rebase started. Commits made during the rebase are discarded.',
        confirmLabel: 'Abort rebase',
        destructive: true,
      });
      if (!ok) return;
      try {
        await ipc.rebaseAbort(path);
        toast.success('Rebase aborted');
      } catch (error) {
        toast.error(`Abort failed: ${(error as { message?: string }).message ?? error}`);
      }
      await onRefresh();
    })();
  };

  const abortMerge = () => {
    void logger.click('abort-merge', 'command-palette');
    close();
    void abortMergeFlow(path);
  };

  const clearState = () => {
    void logger.click('clear-state', 'command-palette');
    close();
    void (async () => {
      const ok = await confirmDialog({
        title: `Clear ${repoState} state?`,
        description: `Git still marks this repository as mid-${repoState}. Clearing removes that marker and keeps every file and commit exactly as it is now. Use this when the ${repoState} is already finished.`,
        confirmLabel: 'Clear state',
      });
      if (!ok) return;
      try {
        await ipc.stateCleanup(path);
        toast.success('State cleared');
      } catch (error) {
        toast.error(`Clear failed: ${(error as { message?: string }).message ?? error}`);
      }
      await onRefresh();
    })();
  };

  useEffect(() => {
    if (!paletteOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        e.stopPropagation();
        const index = parseInt(e.key) - 1;
        const items = Array.from(
          document.querySelectorAll('[cmdk-item]:not([data-disabled="true"])'),
        );
        const item = items[index];
        if (item instanceof HTMLElement) item.click();
      }

      // Tab navigation: input to first item, or between items
      if (e.key === 'Tab') {
        const items = Array.from(
          document.querySelectorAll('[cmdk-item]:not([data-disabled="true"])'),
        );
        if (items.length === 0) return;

        if (e.target instanceof HTMLInputElement) {
          // From input to first item
          if (!e.shiftKey && items[0] instanceof HTMLElement) {
            e.preventDefault();
            items[0].focus();
          }
        } else if (e.target instanceof HTMLElement && e.target.hasAttribute('cmdk-item')) {
          // Between items
          e.preventDefault();
          const currentIndex = items.indexOf(e.target);
          if (currentIndex === -1) return;

          if (e.shiftKey) {
            // Shift+Tab: move backward
            if (currentIndex > 0) {
              const prev = items[currentIndex - 1];
              if (prev instanceof HTMLElement) prev.focus();
            } else {
              // Back to input
              const input = document.querySelector('[cmdk-input]') as HTMLInputElement | null;
              input?.focus();
            }
          } else {
            // Tab: move forward
            if (currentIndex < items.length - 1) {
              const next = items[currentIndex + 1];
              if (next instanceof HTMLElement) next.focus();
            }
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => document.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [paletteOpen]);

  return (
    <Command.Dialog
      open={paletteOpen}
      onOpenChange={setPaletteOpen}
      label="Command palette"
      shouldFilter={mode !== 'fileHistory' && mode !== 'blame'}
      className="fixed left-1/2 top-24 z-50 w-full max-w-lg -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface-overlay shadow-soft"
      data-command-palette-open={paletteOpen || undefined}
    >
      <Command.Input
        value={search}
        onValueChange={setSearch}
        placeholder={
          mode === 'fileHistory'
            ? 'Search a file to see who changed it…'
            : mode === 'blame'
              ? 'Search a file to blame…'
              : mode === 'theme'
                ? 'Search themes…'
                : mode === 'showOnGraph'
                  ? 'Search a branch to show on the graph…'
                  : mode === 'merge'
                    ? 'Search a branch to merge…'
                    : 'Type a command or branch name…'
        }
        onKeyDown={(e) => {
          if (
            (mode === 'fileHistory' ||
              mode === 'blame' ||
              mode === 'theme' ||
              mode === 'showOnGraph' ||
              mode === 'merge') &&
            e.key === 'Backspace' &&
            search === ''
          ) {
            e.preventDefault();
            if (mode === 'theme') abandonThemePreview();
            setMode('commands');
          }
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
        }}
        className="h-11 w-full border-b border-border-subtle bg-transparent px-4 text-sm text-foreground outline-none placeholder:text-faint"
      />
      {mode === 'theme' && <ThemePreviewSync />}
      <Command.List className={paletteListClass}>
        {!((mode === 'fileHistory' || mode === 'blame') && (filesLoading || filesError)) && (
          <Command.Empty className="py-8 text-center text-sm text-faint">No results.</Command.Empty>
        )}

        {(mode === 'fileHistory' || mode === 'blame') && filesLoading && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-faint">
            <Spinner /> Loading files…
          </div>
        )}
        {(mode === 'fileHistory' || mode === 'blame') && !filesLoading && filesError && (
          <div className="py-8 text-center text-sm text-faint">Could not list files.</div>
        )}
        {(mode === 'fileHistory' || mode === 'blame') && !filesLoading && !filesError && (
          <Command.Group heading={mode === 'blame' ? 'Blame' : 'File history'}>
            {visibleFiles.map((file) => (
              <PaletteItem
                key={file}
                icon={mode === 'blame' ? <UserRoundSearch /> : <FileClock />}
                label={file}
                onSelect={() => {
                  close();
                  if (mode === 'blame') useUi.getState().openBlame(file);
                  else useUi.getState().openFileHistory(file);
                }}
              />
            ))}
          </Command.Group>
        )}

        {mode === 'theme' && (
          <Command.Group heading="Color theme">
            {themeChoices.map((t) => (
              <PaletteItem
                key={t.id}
                value={t.id}
                keywords={[t.label]}
                icon={t.base === 'dark' ? <Moon /> : <Sun />}
                label={t.label}
                active={t.id === theme}
                onSelect={() => {
                  themeCommitted.current = true;
                  setTheme(t.id);
                  close();
                }}
              />
            ))}
          </Command.Group>
        )}

        {(mode === 'showOnGraph' || mode === 'merge') && (
          <Command.Group heading={mode === 'merge' ? 'Merge into current' : 'Show on graph'}>
            {pickerBranches.map((branch) => (
              <PaletteItem
                key={`${mode}:${branch.name}`}
                icon={mode === 'merge' ? <GitMerge /> : <GitCommitHorizontal />}
                label={branch.name}
                onSelect={() => {
                  if (!path) return;
                  if (mode === 'showOnGraph') {
                    close();
                    useGraph.getState().setFilters(path, { branch: branch.name });
                    return;
                  }
                  close();
                  void (async () => {
                    try {
                      const result = await useUndo.getState().tracked({
                        path,
                        kind: 'merge',
                        label: `Merge ${branch.name}`,
                        action: () => ipc.merge(path, branch.name, true),
                      });
                      toastOutcome(
                        result as { status?: string; message?: string } | undefined,
                        `Merge ${branch.name} done`,
                      );
                      await onRefresh();
                      await useGraph.getState().reload(path);
                    } catch (error) {
                      toast.error(
                        `Merge ${branch.name} failed: ${(error as { message?: string }).message ?? error}`,
                      );
                    }
                  })();
                }}
              />
            ))}
          </Command.Group>
        )}

        {mode === 'commands' && (
          <>
            <Command.Group heading="Actions">
              <QuickKeyItems>
                <PaletteItem
                  icon={<Palette />}
                  label="Go to Panel…"
                  hint={`${modKey()}⇧?`}
                  onSelect={() => {
                    close();
                    useUi.getState().setPanelsOpen(true);
                  }}
                />
                <PaletteItem
                  icon={<GitBranchPlus />}
                  label="Switch Branch…"
                  hint={`${modKey()}B`}
                  onSelect={() => {
                    close();
                    useUi.getState().setBranchSwitcherOpen(true);
                  }}
                />
                <PaletteItem
                  icon={<TagIcon />}
                  label="Manage tags…"
                  onSelect={() => {
                    close();
                    useUi.getState().setTagsPanelOpen(true);
                  }}
                />
                <PaletteItem
                  icon={<Archive />}
                  label="Manage stashes…"
                  onSelect={() => {
                    close();
                    useUi.getState().setStashesPanelOpen(true);
                  }}
                />
                <PaletteItem
                  icon={<FolderTree />}
                  label="Manage worktrees…"
                  onSelect={() => {
                    close();
                    useUi.getState().setWorktreesPanelOpen(true);
                  }}
                />
                <PaletteItem
                  icon={<History />}
                  label="File history…"
                  hint={`${modKey()}F`}
                  onSelect={() => enterFilePicker('fileHistory')}
                />
                <PaletteItem
                  icon={<UserRoundSearch />}
                  label="Blame…"
                  onSelect={() => enterFilePicker('blame')}
                />
                <PaletteItem
                  icon={<ArrowDownToLine />}
                  label="Pull"
                  hint={`${modKey()}⇧P`}
                  onSelect={() => {
                    if (busy) {
                      toast.info('Pull already in progress');
                      return;
                    }
                    close();
                    void pullOperation(makeContext());
                  }}
                />
                {remotes.length > 1 &&
                  remotes.map((remote) => (
                    <PaletteItem
                      key={`pull-${remote.name}`}
                      icon={<ArrowDownToLine />}
                      label={`Pull from ${remote.name}`}
                      onSelect={() => {
                        if (busy) {
                          toast.info('Pull already in progress');
                          return;
                        }
                        close();
                        void pullOperation(makeContext(), {
                          remote: remote.name,
                          label: `Pull from ${remote.name}`,
                        });
                      }}
                    />
                  ))}
                <PaletteItem
                  icon={<ArrowUpFromLine />}
                  label="Push"
                  hint={`${modKey()}P`}
                  onSelect={() => {
                    if (busy) {
                      toast.info('Push already in progress');
                      return;
                    }
                    close();
                    void pushOperation(makeContext());
                  }}
                />
                {remotes.length > 1 &&
                  remotes.map((remote) => (
                    <PaletteItem
                      key={`push-${remote.name}`}
                      icon={<ArrowUpFromLine />}
                      label={`Push to ${remote.name}`}
                      onSelect={() => {
                        if (busy) {
                          toast.info('Push already in progress');
                          return;
                        }
                        close();
                        void pushOperation(makeContext(), {
                          remote: remote.name,
                          label: `Push to ${remote.name}`,
                        });
                      }}
                    />
                  ))}
                <PaletteItem
                  icon={<Download />}
                  label="View on remote"
                  hint={`${modKey()}⇧G`}
                  onSelect={() => {
                    close();
                    void viewOnRemoteOperation(makeContext());
                  }}
                />
                <PaletteItem
                  icon={<Cloud />}
                  label="Edit remotes…"
                  onSelect={() => {
                    close();
                    openDialog('editRemotes');
                  }}
                />
                {(() => {
                  const headUpstream =
                    branches.find((b) => !b.isRemote && b.isHead)?.upstream ?? null;
                  const prUrl = currentPullRequestUrl(
                    repo,
                    pickForgeRemote(remotes, headUpstream)?.url,
                  );
                  const forgeCurrent = forgeRepoPath !== null && forgeRepoPath === repo?.path;
                  const inApp = forgeCurrent && forgeKind !== null && forgeAccount;
                  return prUrl ? (
                    <PaletteItem
                      icon={<GitPullRequest />}
                      label={`Create ${forgeNoun(forgeCurrent ? forgeKind : null)}`}
                      onSelect={() => {
                        close();
                        if (inApp) openDialog('createPullRequest');
                        else void openExternal(prUrl);
                      }}
                    />
                  ) : null;
                })()}
                <PaletteItem
                  icon={<RefreshCw />}
                  label="Fetch (with tags)"
                  hint={`${modKey()}⇧T`}
                  onSelect={() => {
                    close();
                    void fetchOperation(makeContext());
                  }}
                />
                {remotes.length > 1 &&
                  remotes.map((remote) => (
                    <PaletteItem
                      key={`fetch-${remote.name}`}
                      icon={<RefreshCw />}
                      label={`Fetch from ${remote.name}`}
                      onSelect={() => {
                        close();
                        void fetchOperation(makeContext(), {
                          remote: remote.name,
                          label: `Fetch from ${remote.name}`,
                        });
                      }}
                    />
                  ))}
                <PaletteItem
                  icon={<RefreshCw />}
                  label="Fetch and clear local branches…"
                  onSelect={() => {
                    close();
                    const ctx = makeContext();
                    void fetchAndClearLocalBranches(
                      ctx.path,
                      ctx.remotes[0]?.name ?? 'origin',
                      onRefresh,
                    );
                  }}
                />
                <PaletteItem
                  icon={<GitBranchPlus />}
                  label="Create branch…"
                  hint={`${modKey()}⇧N`}
                  onSelect={() => {
                    close();
                    openDialog('createBranch');
                  }}
                />
              </QuickKeyItems>
              <PaletteItem
                icon={<GitBranchMinus />}
                label="Delete branches…"
                onSelect={() => {
                  close();
                  void openDeleteBranches(onRefresh);
                }}
              />
              <PaletteItem
                icon={<GitCommitHorizontal />}
                label="Show on graph…"
                onSelect={() => enterRefPicker('showOnGraph')}
              />
              <PaletteItem
                icon={<GitMerge />}
                label="Merge into current…"
                onSelect={() => enterRefPicker('merge')}
              />
              <PaletteItem
                icon={<FolderTree />}
                label="New worktree…"
                onSelect={() => {
                  close();
                  openDialog('createWorktree');
                }}
              />
              <PaletteItem
                icon={<TagPlus />}
                label="Create tag…"
                onSelect={() => {
                  close();
                  openDialog('createTag');
                }}
              />
              <PaletteItem
                icon={<Archive />}
                label="Stash changes…"
                hint={`${modKey()}⇧S`}
                onSelect={() => {
                  close();
                  openDialog('createStash');
                }}
              />
              {stashes.length > 0 && (
                <PaletteItem
                  icon={<ArchiveRestore />}
                  label={`Pop latest stash: ${stashes[0].message}`}
                  onSelect={() => run('Pop stash', () => ipc.stashPop(path, 0))}
                />
              )}
              <PaletteItem
                icon={<MessageCircleReply />}
                label="Amend last commit"
                onSelect={() => {
                  close();
                  const draft = useCommitDraft.getState();
                  if (draft.drafts[path] || draft.amendFor === path) return;
                  draft.setAmend(path, true);
                }}
              />
              <PaletteItem
                icon={<MessageCircleCode />}
                label="Go to commit summary"
                hint={`${modKey()}G`}
                onSelect={() => {
                  close();
                  useUi.getState().focusCommitSummary();
                }}
              />
              {nextUndo && (
                <PaletteItem
                  icon={<Undo2 />}
                  label={`Undo: ${nextUndo.label}`}
                  hint={`${modKey()}Z`}
                  onSelect={() => runHistory('undo')}
                />
              )}
              {nextRedo && (
                <PaletteItem
                  icon={<Redo2 />}
                  label={`Redo: ${nextRedo.label}`}
                  hint={`${modKey()}⇧Z`}
                  onSelect={() => runHistory('redo')}
                />
              )}
              <PaletteItem
                icon={<RefreshCw />}
                label="Refresh"
                hint={`${modKey()}R`}
                onSelect={() => {
                  close();
                  void onRefresh();
                }}
              />
            </Command.Group>

            {repoState !== 'clean' && (
              <Command.Group heading="Repository state">
                {repoState === 'rebase' && (
                  <>
                    <PaletteItem
                      icon={<Redo2 />}
                      label="Continue rebase"
                      onSelect={continueRebase}
                    />
                    <PaletteItem icon={<Undo2 />} label="Abort rebase" onSelect={abortRebase} />
                  </>
                )}
                {repoState === 'merge' && (
                  <PaletteItem icon={<Undo2 />} label="Abort merge" onSelect={abortMerge} />
                )}
                <PaletteItem
                  icon={<Check />}
                  label="Clear repository state"
                  onSelect={clearState}
                />
              </Command.Group>
            )}

            <Command.Group heading="Repository">
              <PaletteItem
                icon={<FolderOpen />}
                label="Open repository…"
                onSelect={openRepository}
              />
              {repo &&
                externalEditor !== 'none' &&
                !editorsLoading &&
                !isStaleEditor(installedEditors, externalEditor) && (
                  <PaletteItem
                    icon={<EditorIcon id={externalEditor} />}
                    label={`Open repository in ${externalEditorLabel(externalEditor)}`}
                    onSelect={() => {
                      close();
                      void openInChosenEditor(repo.path, externalEditor);
                    }}
                  />
                )}
              <PaletteItem
                icon={<FolderGit2 />}
                label="Clone repository…"
                onSelect={() => {
                  close();
                  openDialog('clone');
                }}
              />
              <PaletteItem
                icon={<X />}
                label="Close all tabs"
                hint={`${modKey()}⇧W`}
                onSelect={() => {
                  close();
                  const tabs = useUi.getState().repoTabs;
                  tabs.forEach((path) => killTerminalSession(path));
                  useUi.getState().closeAllTabs();
                  useRepo.getState().close();
                  navigate('/welcome');
                }}
              />
              <PaletteItem
                icon={<Home />}
                label="Back to repositories"
                onSelect={() => {
                  close();
                  navigate('/welcome');
                }}
              />
            </Command.Group>

            {worktrees.some((w) => !w.isCurrent && !w.isMissing) && (
              <Command.Group heading="Switch worktree">
                {worktrees
                  .filter((w) => !w.isCurrent && !w.isMissing)
                  .map((w) => (
                    <PaletteItem
                      key={w.path}
                      icon={<FolderTree />}
                      label={`${w.name}${w.branch ? ` · ${w.branch}` : ''}`}
                      onSelect={() => {
                        close();
                        void open(w.path).catch((error) =>
                          toast.error(
                            `Could not open worktree: ${(error as { message?: string }).message ?? error}`,
                          ),
                        );
                      }}
                    />
                  ))}
              </Command.Group>
            )}

            {submodules.length > 0 && (
              <Command.Group heading="Submodules">
                {submodules.map((sub) => (
                  <PaletteItem
                    key={`open-${sub.name}`}
                    icon={<FolderGit2 />}
                    label={`Open ${sub.path}`}
                    onSelect={() => {
                      close();
                      void useRepo
                        .getState()
                        .open(`${path}/${sub.path}`)
                        .catch(() =>
                          toast.error(
                            `Could not open ${sub.path} — the submodule may not be initialized. Run "Update" on it first.`,
                          ),
                        );
                    }}
                  />
                ))}
                {submodules.map((sub) => (
                  <PaletteItem
                    key={`update-${sub.name}`}
                    icon={<Boxes />}
                    label={`Update ${sub.name}`}
                    onSelect={() => run(`Update ${sub.name}`, () => ipc.submoduleUpdate(path, sub.name))}
                  />
                ))}
              </Command.Group>
            )}

            {otherRepos.length > 0 && (
              <Command.Group heading="Switch repository">
                {otherRepos.map((recent) => (
                  <PaletteItem
                    key={recent.path}
                    icon={<FolderGit2 />}
                    label={recent.name}
                    onSelect={() => {
                      close();
                      void open(recent.path).catch((error) =>
                        toast.error(
                          `Could not open: ${(error as { message?: string }).message ?? error}`,
                        ),
                      );
                    }}
                  />
                ))}
              </Command.Group>
            )}

            <Command.Group heading="View">
              <PaletteItem
                icon={<SquareTerminal />}
                label="Toggle terminal"
                hint="Ctrl+`"
                onSelect={() => {
                  close();
                  toggleTerminal();
                }}
              />
              <PaletteItem
                icon={<ZoomIn />}
                label="Zoom in"
                hint={`${modKey()}+`}
                onSelect={() => {
                  close();
                  zoomIn();
                }}
              />
              <PaletteItem
                icon={<ZoomOut />}
                label="Zoom out"
                hint={`${modKey()}-`}
                onSelect={() => {
                  close();
                  zoomOut();
                }}
              />
              <PaletteItem
                icon={<Palette />}
                label="Color theme"
                keywords={['theme', 'appearance', 'dark', 'light']}
                onSelect={enterThemeMode}
              />
              <PaletteItem
                icon={<Settings />}
                label="Settings"
                hint={`${modKey()},`}
                onSelect={() => {
                  close();
                  openDialog('settings');
                }}
              />
              <PaletteItem
                icon={<SquareTerminal />}
                label="Install command line tool"
                onSelect={() => {
                  close();
                  void installCliTool().catch((error) =>
                    toast.error(
                      `Could not install: ${(error as { message?: string }).message ?? error}`,
                    ),
                  );
                }}
              />
              <PaletteItem
                icon={<Download />}
                label="Check for updates"
                onSelect={() => {
                  close();
                  void import('@/features/updater/check').then(({ checkForUpdates }) =>
                    checkForUpdates({ silent: false }),
                  );
                }}
              />
            </Command.Group>

            <Command.Group heading="Help">
              <PaletteItem
                icon={<Download />}
                label="Documentation"
                onSelect={async () => {
                  close();
                  await openExternal('https://github.com/noyobo/angkorgit');
                }}
              />
              <PaletteItem
                icon={<Download />}
                label="Report Issue…"
                onSelect={async () => {
                  close();
                  await openExternal('https://github.com/noyobo/angkorgit/issues/new');
                }}
              />
            </Command.Group>
          </>
        )}
      </Command.List>
    </Command.Dialog>
  );
}

function ThemePreviewSync() {
  const value = useCommandState((s) => s.value);
  useEffect(() => {
    if (THEMES.some((t) => t.id === value)) applyTheme(value as Theme);
  }, [value]);
  return null;
}

function QuickKeyItems({ children }: { children: React.ReactNode }) {
  const [quickKeys, setQuickKeys] = React.useState<Map<number, number>>(new Map());

  React.useEffect(() => {
    const updateQuickKeys = () => {
      const items = Array.from(
        document.querySelectorAll('[cmdk-item]:not([data-disabled="true"])'),
      );
      const newQuickKeys = new Map<number, number>();
      items.forEach((item, index) => {
        if (index < 9 && item instanceof HTMLElement) {
          const itemIndex = parseInt(item.getAttribute('data-item-index') ?? '-1');
          if (itemIndex >= 0) {
            newQuickKeys.set(itemIndex, index + 1);
          }
        }
      });
      setQuickKeys(newQuickKeys);
    };

    const timer = setTimeout(updateQuickKeys, 0);
    return () => clearTimeout(timer);
  });

  let itemIndex = 0;
  return (
    <>
      {React.Children.map(children, (child) => {
        if (!React.isValidElement(child)) return child;
        const currentIndex = itemIndex++;
        const quickKey = quickKeys.get(currentIndex);
        return React.cloneElement(
          child as React.ReactElement<{ quickKey?: number; 'data-item-index'?: number }>,
          {
            quickKey,
            'data-item-index': currentIndex,
          },
        );
      })}
    </>
  );
}

function PaletteItem({
  icon,
  label,
  hint,
  quickKey,
  value,
  keywords,
  active,
  onSelect,
  ...rest
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  quickKey?: number;
  value?: string;
  keywords?: string[];
  active?: boolean;
  onSelect: () => void;
  'data-item-index'?: number;
}) {
  return (
    <Command.Item
      value={value ?? label}
      keywords={keywords}
      onSelect={() => {
        onSelect();
      }}
      className="flex cursor-default select-none items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-foreground data-[selected=true]:bg-surface-raised [&_svg]:size-4 [&_svg]:text-muted"
      {...rest}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="shrink-0 text-[11px] text-muted/70">{hint}</span>}
      {active && <Check className="size-3.5 shrink-0 text-primary" />}
      {quickKey !== undefined && (
        <span className="flex shrink-0 items-center gap-0.5 opacity-60">
          <Kbd className="text-[10px]">{modKey()}</Kbd>
          <Kbd className="text-[10px]">{quickKey}</Kbd>
        </span>
      )}
    </Command.Item>
  );
}
