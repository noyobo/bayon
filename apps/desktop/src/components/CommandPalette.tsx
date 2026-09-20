import { defaultBranchName, forgeNoun, pickForgeRemote, webUrl } from '@bayon/core';
import {
  applyTheme,
  oppositeTheme,
  Spinner,
  THEMES,
  type Theme,
  themeBase,
} from '@bayon/design-system';
import { Command, useCommandState } from 'cmdk';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowDownUp,
  ArrowUpFromLine,
  Ban,
  BookOpen,
  Boxes,
  Bug,
  Check,
  CircleArrowDown,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Columns2,
  Combine,
  Download,
  Eraser,
  ExternalLink,
  FileClock,
  FolderDown,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GitBranch,
  GitBranchMinus,
  GitBranchPlus,
  GitCommitHorizontal,
  GitCompare,
  GitMerge,
  GitPullRequest,
  Globe,
  HardDriveDownload,
  History,
  Home,
  Layers,
  Layers2,
  ListRestart,
  MessageCircleCode,
  MessageCirclePlus,
  MessageCircleReply,
  Moon,
  Palette,
  Pencil,
  Play,
  Redo2,
  RotateCw,
  Settings,
  SquareTerminal,
  Sun,
  SunMoon,
  Tag as TagIcon,
  Undo2,
  UserRoundSearch,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { syncWindowChrome } from '@/app/bootTheme';
import { useNav } from '@/app/nav';
import { confirmDialog } from '@/components/confirm';
import { EditorIcon } from '@/components/EditorIcon';
import { TerminalIcon } from '@/components/TerminalIcon';
import { ipc, openExternal, pickDirectory } from '@/core/ipc';
import { logger } from '@/core/logger';
import { focusOrOpenCommitBox } from '@/features/commit/openCommitBox';
import { useCommitDraft } from '@/features/commit/store';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { useUndo } from '@/features/history/store';
import { openDeleteBranches } from '@/features/repository/deleteBranches';
import { fetchAndClearLocalBranches } from '@/features/repository/fetchClear';
import { abortMergeFlow } from '@/features/repository/merge';
import {
  confirmDiscardAllChanges,
  fetchAllOperation,
  fetchOperation,
  type OperationContext,
  pullOperation,
  pushOperation,
  syncOperation,
  viewOnRemoteOperation,
} from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { installCliTool } from '@/features/settings/cliTool';
import { isStaleEditor, openInChosenEditor, useEditors } from '@/features/settings/editors';
import { externalEditorLabel, externalTerminalLabel, useSettings } from '@/features/settings/store';
import { openInChosenTerminal, useTerminals } from '@/features/settings/terminals';
import { killTerminalSession } from '@/features/terminal/sessions';
import { type CommandPaletteMode, useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { currentPullRequestUrl, modKey } from '@/shared/utils';
import { PaletteItem, PaletteShell, visiblePaletteItems } from './PaletteShell';
import { TagPlus } from './TagPlus';

const REF_PICKERS = new Set<CommandPaletteMode>([
  'showOnGraph',
  'merge',
  'rebase',
  'squashMerge',
  'compare',
]);

const REF_PICKER_COPY: Record<
  'showOnGraph' | 'merge' | 'rebase' | 'squashMerge' | 'compare',
  { placeholder: string; heading: string }
> = {
  showOnGraph: {
    placeholder: 'Search a branch to show on the graph…',
    heading: 'Graph scope',
  },
  merge: {
    placeholder: 'Search a branch to merge…',
    heading: 'Merge into current',
  },
  rebase: {
    placeholder: 'Search a branch to rebase onto…',
    heading: 'Rebase current branch',
  },
  squashMerge: {
    placeholder: 'Search a branch to squash-merge…',
    heading: 'Squash and merge into current',
  },
  compare: {
    placeholder: 'Search a branch to compare…',
    heading: 'Compare to branch',
  },
};

export function CommandPalette({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const repo = useRepo((s) => s.repo);
  const busy = useRepo((s) => s.busy);
  const graphScope = useGraph((s) => s.scope);
  const branches = useRepo((s) => s.branches);
  const remotes = useRepo((s) => s.remotes);
  const recents = useRepo((s) => s.recents);
  const worktrees = useRepo((s) => s.worktrees);
  const stashes = useRepo((s) => s.stashes);
  const submodules = useRepo((s) => s.submodules);
  const open = useRepo((s) => s.open);
  const paletteOpen = useUi((s) => s.paletteOpen);
  const paletteIntent = useUi((s) => s.paletteIntent);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const toggleTerminal = useUi((s) => s.toggleTerminal);
  const openDialog = useUi((s) => s.openDialog);
  const theme = useSettings((s) => s.theme);
  const followSystem = useSettings((s) => s.followSystem);
  const externalEditor = useSettings((s) => s.externalEditor);
  const externalTerminal = useSettings((s) => s.externalTerminal);
  const { editors: installedEditors, loading: editorsLoading } = useEditors();
  const { terminals: installedTerminals, loading: terminalsLoading } = useTerminals();
  const setTheme = useSettings((s) => s.setTheme);
  const setFollowSystem = useSettings((s) => s.setFollowSystem);
  const zoomIn = useSettings((s) => s.zoomIn);
  const zoomOut = useSettings((s) => s.zoomOut);
  const forgeRepoPath = useForge((s) => s.repoPath);
  const forgeKind = useForge((s) => s.remote?.kind ?? null);
  const forgeAccount = useForge((s) => s.hasAccount);
  const undoStack = useUndo((s) => s.undoStack);
  const redoStack = useUndo((s) => s.redoStack);
  const navigate = useNav((s) => s.go);

  const path = repo?.path ?? '';
  const repoState = repo?.state ?? 'clean';
  const defaultName = defaultBranchName(branches);
  const onDefaultBranch = !!defaultName && repo?.headBranch === defaultName;
  const otherRepos = recents.filter((r) => r.path !== path).slice(0, 8);
  const nextUndo = [...undoStack].reverse().find((e) => e.repoPath === path);
  const nextRedo = [...redoStack].reverse().find((e) => e.repoPath === path);
  const headUpstream = branches.find((b) => !b.isRemote && b.isHead)?.upstream ?? null;
  const unpublished = Boolean(repo && !repo.isDetached && repo.headBranch && !headUpstream);
  const forgeCurrent = forgeRepoPath !== null && forgeRepoPath === repo?.path;
  const prNoun = forgeNoun(forgeCurrent ? forgeKind : null);

  const makeContext = (): OperationContext => ({
    path,
    branches,
    remotes,
    source: 'command-palette',
  });

  const [mode, setMode] = useState<CommandPaletteMode>('commands');
  const [search, setSearch] = useState('');
  const themeOrigin = useRef<Theme | null>(null);
  const themeCommitted = useRef(false);
  const [files, setFiles] = useState<string[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState(false);
  const filesRequest = useRef(0);

  const abandonThemePreview = () => {
    if (!themeCommitted.current && themeOrigin.current) {
      applyTheme(document.documentElement, themeOrigin.current);
      void syncWindowChrome(themeOrigin.current);
    }
    themeCommitted.current = false;
    themeOrigin.current = null;
  };

  useEffect(() => {
    if (paletteOpen) {
      setMode(paletteIntent);
      setSearch('');
      return;
    }
    if (!themeCommitted.current && themeOrigin.current) {
      applyTheme(document.documentElement, themeOrigin.current);
      void syncWindowChrome(themeOrigin.current);
    }
    themeCommitted.current = false;
    themeOrigin.current = null;
  }, [paletteOpen, paletteIntent]);

  const enterThemeMode = () => {
    themeOrigin.current = useSettings.getState().theme;
    themeCommitted.current = false;
    setMode('theme');
    setSearch('');
  };

  const enterRefPicker = (
    picker: 'showOnGraph' | 'merge' | 'rebase' | 'squashMerge' | 'compare',
  ) => {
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

  const pickerBranches = !REF_PICKERS.has(mode)
    ? []
    : branches.filter((b) => {
        if (mode === 'showOnGraph') return true;
        if (!b.isRemote && (b.isHead || b.name === repo?.headBranch)) return false;
        return true;
      });
  const themeChoices =
    mode !== 'theme'
      ? []
      : [...THEMES].sort((a, b) => Number(b.id === theme) - Number(a.id === theme));
  const lightDarkTarget = oppositeTheme(theme);

  const close = () => setPaletteOpen(false);

  const runTracked = (
    kind: 'merge' | 'rebase',
    label: string,
    action: () => Promise<{ status?: string; message?: string }>,
  ) => {
    close();
    void (async () => {
      try {
        const result = await useUndo.getState().tracked({ path, kind, label, action });
        toastOutcome(result, `${label} done`);
        await onRefresh();
        await useGraph.getState().reload(path);
      } catch (error) {
        toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
      }
    })();
  };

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

  const continueOperation = () => {
    void logger.click(`continue-${repoState}`, 'command-palette');
    close();
    void (async () => {
      try {
        const outcome = await ipc.operationContinue(path);
        toastOutcome(outcome, 'Operation continued');
      } catch (error) {
        toast.error(`Continue failed: ${(error as { message?: string }).message ?? error}`);
      }
      await onRefresh();
    })();
  };

  const abortOperation = () => {
    const label = repoState === 'cherrypick' ? 'cherry-pick' : 'revert';
    void logger.click(`abort-${repoState}`, 'command-palette');
    close();
    void (async () => {
      const ok = await confirmDialog({
        title: `Abort ${label}?`,
        description: `This restores the branch to where it was before the ${label} started.`,
        confirmLabel: `Abort ${label}`,
        destructive: true,
      });
      if (!ok) return;
      try {
        await ipc.operationAbort(path);
        toast.success(`${label === 'cherry-pick' ? 'Cherry-pick' : 'Revert'} aborted`);
      } catch (error) {
        toast.error(`Abort failed: ${(error as { message?: string }).message ?? error}`);
      }
      await onRefresh();
    })();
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
        const items = visiblePaletteItems(document.querySelector('[data-command-palette-open]'));
        const item = items[index];
        if (item) item.click();
      }

      // Tab navigation: input to first item, or between items
      if (e.key === 'Tab') {
        const items = visiblePaletteItems(document.querySelector('[data-command-palette-open]'));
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
    <PaletteShell
      open={paletteOpen}
      onOpenChange={setPaletteOpen}
      numbered
      label="Command palette"
      search={search}
      onSearchChange={setSearch}
      shouldFilter={mode !== 'fileHistory' && mode !== 'blame'}
      dataAttribute="data-command-palette-open"
      searchPlaceholder={
        mode === 'fileHistory'
          ? 'Search a file to see who changed it…'
          : mode === 'blame'
            ? 'Search a file to blame…'
            : mode === 'theme'
              ? 'Search themes…'
              : REF_PICKERS.has(mode)
                ? REF_PICKER_COPY[
                    mode as 'showOnGraph' | 'merge' | 'rebase' | 'squashMerge' | 'compare'
                  ].placeholder
                : 'Type a command or search…'
      }
      onSearchKeyDown={(e) => {
        if (
          (mode === 'fileHistory' ||
            mode === 'blame' ||
            mode === 'theme' ||
            REF_PICKERS.has(mode)) &&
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
    >
      {mode === 'theme' && <ThemePreviewSync />}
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
          <PaletteItem
            value="follow-system"
            keywords={['follow', 'system', 'os', 'auto', 'appearance']}
            icon={<SunMoon />}
            label="Follow system appearance"
            active={followSystem}
            onSelect={() => {
              themeCommitted.current = true;
              setFollowSystem(true);
              close();
            }}
          />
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

      {REF_PICKERS.has(mode) && (
        <Command.Group
          heading={
            REF_PICKER_COPY[mode as 'showOnGraph' | 'merge' | 'rebase' | 'squashMerge' | 'compare']
              .heading
          }
        >
          {mode === 'showOnGraph' && (
            <>
              <PaletteItem
                icon={<GitBranch />}
                label="Current branch"
                keywords={['auto', 'head', 'default']}
                active={graphScope.kind === 'auto'}
                onSelect={() => {
                  if (!path) return;
                  close();
                  useGraph.getState().setScope(path, { kind: 'auto' });
                }}
              />
              <PaletteItem
                icon={<GitCommitHorizontal />}
                label="All branches"
                keywords={['every', 'refs', 'tags', 'stashes']}
                active={graphScope.kind === 'all'}
                onSelect={() => {
                  if (!path) return;
                  close();
                  useGraph.getState().setScope(path, { kind: 'all' });
                }}
              />
            </>
          )}
          {pickerBranches.map((branch) => (
            <PaletteItem
              key={`${mode}:${branch.name}`}
              icon={
                mode === 'showOnGraph' ? (
                  <GitCommitHorizontal />
                ) : mode === 'rebase' ? (
                  <ListRestart />
                ) : mode === 'compare' ? (
                  <GitCompare />
                ) : (
                  <GitMerge />
                )
              }
              label={branch.name}
              active={
                mode === 'showOnGraph' &&
                graphScope.kind === 'ref' &&
                graphScope.name === branch.name
              }
              onSelect={() => {
                if (!path) return;
                if (mode === 'showOnGraph') {
                  close();
                  useGraph.getState().setScope(path, { kind: 'ref', name: branch.name });
                  return;
                }
                if (mode === 'compare') {
                  const fromOid = branch.targetOid;
                  const toOid = repo?.headOid;
                  if (!fromOid || !toOid) {
                    toast.error('Could not compare — missing commit');
                    return;
                  }
                  close();
                  useUi.getState().openRangeDiff({
                    fromOid,
                    toOid,
                    fromLabel: branch.name,
                    toLabel: repo?.headBranch ?? 'HEAD',
                  });
                  return;
                }
                if (mode === 'rebase') {
                  runTracked('rebase', `Rebase onto ${branch.name}`, () =>
                    ipc.rebase(path, branch.name),
                  );
                  return;
                }
                if (mode === 'squashMerge') {
                  runTracked('merge', `Squash merge ${branch.name}`, () =>
                    ipc.squashMerge(path, branch.name),
                  );
                  return;
                }
                runTracked('merge', `Merge ${branch.name}`, () =>
                  ipc.merge(path, branch.name, true),
                );
              }}
            />
          ))}
        </Command.Group>
      )}

      {mode === 'commands' && (
        <>
          <Command.Group heading="Branches manager">
            <PaletteItem
              icon={<GitBranch />}
              label="Switch Branch…"
              hint={`${modKey()}B`}
              onSelect={() => {
                close();
                useUi.getState().setBranchSwitcherOpen(true);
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
            {repo?.headBranch && !repo.isDetached && (
              <PaletteItem
                icon={<Pencil />}
                label="Rename branch…"
                hint={`${modKey()}⇧R`}
                onSelect={() => {
                  close();
                  openDialog('rename', repo.headBranch ?? '');
                }}
              />
            )}
            <PaletteItem
              icon={<GitBranchMinus />}
              label="Delete branches…"
              hint={`${modKey()}⇧D`}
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
            {defaultName && !onDefaultBranch && (
              <PaletteItem
                icon={<CircleArrowDown />}
                label={`Update from ${defaultName}`}
                hint={`${modKey()}⇧U`}
                onSelect={() => {
                  if (!path || !defaultName) return;
                  runTracked('merge', `Update from ${defaultName}`, () =>
                    ipc.merge(path, defaultName, false),
                  );
                }}
              />
            )}
            <PaletteItem
              icon={<GitCompare />}
              label="Compare to branch…"
              hint={`${modKey()}⇧B`}
              onSelect={() => enterRefPicker('compare')}
            />
            <PaletteItem
              icon={<GitMerge />}
              label="Merge into current…"
              hint={`${modKey()}⇧M`}
              onSelect={() => enterRefPicker('merge')}
            />
            <PaletteItem
              icon={<Combine />}
              label="Squash and merge into current…"
              hint={`${modKey()}⇧H`}
              onSelect={() => enterRefPicker('squashMerge')}
            />
            <PaletteItem
              icon={<ListRestart />}
              label="Rebase current branch…"
              hint={`${modKey()}⇧E`}
              onSelect={() => enterRefPicker('rebase')}
            />
            {defaultName && repo?.headBranch && !onDefaultBranch && remotes.length > 0 && (
              <PaletteItem
                icon={<ExternalLink />}
                label="Compare on remote"
                hint={`${modKey()}⇧C`}
                onSelect={() => {
                  const head = repo.headBranch;
                  if (!head || !defaultName) return;
                  const headUpstream =
                    branches.find((b) => !b.isRemote && b.isHead)?.upstream ?? null;
                  const remote = pickForgeRemote(remotes, headUpstream);
                  const url = webUrl(remote?.url ?? remotes[0].url, {
                    kind: 'compare',
                    base: defaultName,
                    head,
                  });
                  if (!url) {
                    toast.error('Could not build a compare URL');
                    return;
                  }
                  close();
                  void openExternal(url);
                }}
              />
            )}
            {defaultName && repo?.headOid && repo.headBranch && !onDefaultBranch && (
              <PaletteItem
                icon={<Columns2 />}
                label={`Preview ${prNoun}`}
                hint={`${modKey()}⌥P`}
                onSelect={() => {
                  const base = branches.find((b) => !b.isRemote && b.name === defaultName);
                  if (!base || !repo.headOid) {
                    toast.error('Could not preview — missing default branch');
                    return;
                  }
                  close();
                  useUi.getState().openRangeDiff({
                    fromOid: base.targetOid,
                    toOid: repo.headOid,
                    fromLabel: defaultName,
                    toLabel: repo.headBranch ?? 'HEAD',
                  });
                }}
              />
            )}
            {(() => {
              const prUrl = currentPullRequestUrl(
                repo,
                pickForgeRemote(remotes, headUpstream)?.url,
              );
              const inApp = forgeCurrent && forgeKind !== null && forgeAccount;
              return prUrl ? (
                <PaletteItem
                  icon={<GitPullRequest />}
                  label={`Create ${prNoun}`}
                  onSelect={() => {
                    close();
                    if (inApp) openDialog('createPullRequest');
                    else void openExternal(prUrl);
                  }}
                />
              ) : null;
            })()}
            <PaletteItem
              icon={<Eraser />}
              label="Discard all changes…"
              hint={`${modKey()}⇧⌫`}
              onSelect={() => {
                close();
                void confirmDiscardAllChanges(path);
              }}
            />
          </Command.Group>

          <Command.Group heading="Actions">
            <PaletteItem
              icon={<Layers />}
              label="Go to Panel…"
              hint={`${modKey()}⇧?`}
              onSelect={() => {
                close();
                useUi.getState().setPanelsOpen(true);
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
              icon={<Layers2 />}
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
              icon={<ArrowUpFromLine />}
              label="Force push"
              keywords={['force', 'push']}
              onSelect={() => {
                if (busy) {
                  toast.info('Push already in progress');
                  return;
                }
                close();
                void pushOperation(makeContext(), { force: true, label: 'Push (force)' });
              }}
            />
            {unpublished && remotes.length > 0 && (
              <PaletteItem
                icon={<CloudUpload />}
                label="Publish branch"
                keywords={['publish', 'upstream', 'push']}
                onSelect={() => {
                  if (busy) {
                    toast.info('Push already in progress');
                    return;
                  }
                  close();
                  void pushOperation(makeContext(), { label: 'Publish' });
                }}
              />
            )}
            {!unpublished && remotes.length > 0 && repo?.headBranch && !repo.isDetached && (
              <PaletteItem
                icon={<ArrowDownUp />}
                label="Sync"
                keywords={['pull', 'push', 'sync']}
                onSelect={() => {
                  if (busy) {
                    toast.info('Sync already in progress');
                    return;
                  }
                  close();
                  void syncOperation(makeContext());
                }}
              />
            )}
            <PaletteItem
              icon={<Globe />}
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
            <PaletteItem
              icon={<CloudDownload />}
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
                  icon={<CloudDownload />}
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
              icon={<CloudDownload />}
              label="Fetch from all remotes"
              keywords={['fetch all', 'all branches', 'all remotes']}
              onSelect={() => {
                close();
                void fetchAllOperation(makeContext());
              }}
            />
            <PaletteItem
              icon={<CloudOff />}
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
              icon={<FolderPlus />}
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
              icon={<MessageCirclePlus />}
              label="Commit box…"
              keywords={['commit message', 'summary', 'description']}
              onSelect={() => {
                close();
                openDialog('commitBox');
              }}
            />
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
                focusOrOpenCommitBox();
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
              icon={<RotateCw />}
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
                  <PaletteItem icon={<Play />} label="Continue rebase" onSelect={continueRebase} />
                  <PaletteItem icon={<Ban />} label="Abort rebase" onSelect={abortRebase} />
                </>
              )}
              {repoState === 'merge' && (
                <PaletteItem icon={<Ban />} label="Abort merge" onSelect={abortMerge} />
              )}
              {(repoState === 'cherrypick' || repoState === 'revert') && (
                <>
                  <PaletteItem
                    icon={<Play />}
                    label={`Continue ${repoState === 'cherrypick' ? 'cherry-pick' : 'revert'}`}
                    onSelect={continueOperation}
                  />
                  <PaletteItem
                    icon={<Ban />}
                    label={`Abort ${repoState === 'cherrypick' ? 'cherry-pick' : 'revert'}`}
                    onSelect={abortOperation}
                  />
                </>
              )}
              <PaletteItem icon={<Check />} label="Clear repository state" onSelect={clearState} />
            </Command.Group>
          )}

          <Command.Group heading="Repository">
            <PaletteItem icon={<FolderOpen />} label="Open repository…" onSelect={openRepository} />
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
            {repo &&
              externalTerminal !== 'none' &&
              !terminalsLoading &&
              !isStaleEditor(installedTerminals, externalTerminal) && (
                <PaletteItem
                  icon={<TerminalIcon id={externalTerminal} />}
                  label={`Open repository in ${externalTerminalLabel(externalTerminal)}`}
                  onSelect={() => {
                    close();
                    void openInChosenTerminal(repo.path, externalTerminal);
                  }}
                />
              )}
            <PaletteItem
              icon={<FolderDown />}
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
                  onSelect={() =>
                    run(`Update ${sub.name}`, () => ipc.submoduleUpdate(path, sub.name))
                  }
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
            {lightDarkTarget && (
              <PaletteItem
                icon={themeBase(theme) === 'dark' ? <Sun /> : <Moon />}
                label={
                  themeBase(theme) === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
                }
                keywords={['theme', 'appearance', 'dark', 'light', 'toggle']}
                onSelect={() => {
                  close();
                  setTheme(lightDarkTarget);
                }}
              />
            )}
            <PaletteItem
              icon={<SunMoon />}
              label="Follow system appearance"
              keywords={['theme', 'appearance', 'system', 'os', 'auto']}
              active={followSystem}
              onSelect={() => {
                close();
                setFollowSystem(true);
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
              icon={<HardDriveDownload />}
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
              icon={<BookOpen />}
              label="Documentation"
              onSelect={async () => {
                close();
                await openExternal('https://github.com/noyobo/bayon');
              }}
            />
            <PaletteItem
              icon={<Bug />}
              label="Report Issue…"
              onSelect={async () => {
                close();
                await openExternal('https://github.com/noyobo/bayon/issues/new');
              }}
            />
          </Command.Group>
        </>
      )}
    </PaletteShell>
  );
}

function ThemePreviewSync() {
  const value = useCommandState((s) => s.value);
  useEffect(() => {
    if (!THEMES.some((t) => t.id === value)) return;
    applyTheme(document.documentElement, value as Theme);
    void syncWindowChrome(value as Theme);
  }, [value]);
  return null;
}
