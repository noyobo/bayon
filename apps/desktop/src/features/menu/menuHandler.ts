// Frontend menu event handlers
// Wires native menu clicks to existing UI actions

import { defaultBranchName, pickForgeRemote, webUrl } from '@angkorgit/core';
import { toast } from 'sonner';
import { ipc, openExternal } from '@/core/ipc';
import { logger } from '@/core/logger';
import { useGraph } from '@/features/graph/store';
import { useUndo } from '@/features/history/store';
import {
  confirmDiscardAllChanges,
  fetchOperation,
  pullOperation,
  pushOperation,
  viewOnRemoteOperation,
} from '@/features/repository/operations';
import { useRepo } from '@/features/repository/store';
import { openInChosenEditor } from '@/features/settings/editors';
import { useSettings } from '@/features/settings/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { switchDesktopSurface } from '@/features/ui/desktopSurface';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';

type MenuEventId =
  | 'about'
  | 'settings'
  | 'install-cli'
  | 'open-repo'
  | 'clone-repo'
  | 'find'
  | 'show-changes'
  | 'show-history'
  | 'show-tabs'
  | 'show-branches'
  | 'show-worktrees'
  | 'go-summary'
  | 'toggle-terminal'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'push'
  | 'pull'
  | 'fetch'
  | 'open-in-terminal'
  | 'open-in-finder'
  | 'open-in-editor'
  | 'view-on-forge'
  | 'new-worktree'
  | 'refresh'
  | 'close-all-tabs'
  | 'new-branch'
  | 'rename-branch'
  | 'delete-branch'
  | 'discard-all'
  | 'stash-changes'
  | 'update-from-default'
  | 'compare-to-branch'
  | 'merge-branch'
  | 'squash-merge'
  | 'rebase-branch'
  | 'compare-on-remote'
  | 'preview-pr'
  | 'create-pr'
  | 'show-docs'
  | 'show-shortcuts'
  | 'report-issue'
  | 'show-logs';

export async function handleMenuEvent(
  event: MenuEventId,
  navigate: (path: string) => void,
): Promise<void> {
  void logger.click(`menu-${event}`, 'menu-item');
  const repo = useRepo.getState().repo;
  const repoPath = repo?.path ?? null;
  const ui = useUi.getState();

  try {
    switch (event) {
      // App menu
      case 'about':
        ui.openDialog('settings');
        // TODO: Navigate to About tab when we add one
        break;

      case 'settings':
        ui.openDialog('settings');
        break;

      case 'install-cli':
        void import('@/features/settings/cliTool').then(({ installCliTool }) =>
          installCliTool().catch((error) =>
            toast.error(`Could not install: ${(error as { message?: string }).message ?? error}`),
          ),
        );
        break;

      // File menu
      case 'open-repo': {
        ui.setRecentReposOpen(true);
        break;
      }

      case 'clone-repo':
        ui.openDialog('clone');
        navigate('/welcome');
        break;

      // Edit menu - Find
      case 'find':
        // Focus search in graph if on repo page
        if (repo) {
          // The graph's Cmd+F handler will focus the search box
          ui.focusGraph();
        }
        break;

      // View menu
      case 'show-changes':
        if (repo) {
          if (ui.workspaceLayout === 'desktop') {
            switchDesktopSurface('changes');
          } else {
            useGraph.getState().select(null); // Deselect to show working copy
            ui.focusGraph();
          }
        }
        break;

      case 'show-history':
        if (repo) {
          if (ui.workspaceLayout === 'desktop') {
            switchDesktopSurface('history');
          } else {
            // Just focus graph (already showing history)
            ui.focusGraph();
          }
        }
        break;

      case 'show-tabs':
        // Open command palette filtered to tabs (if we implement that)
        // For now, just open palette
        ui.setPaletteOpen(true);
        break;

      case 'show-branches':
        if (repo) {
          ui.setBranchSwitcherOpen(true);
        }
        break;

      case 'show-worktrees':
        ui.setWorktreesPanelOpen(true);
        break;

      case 'go-summary':
        // Focus commit summary box
        if (repo) {
          useGraph.getState().select(null); // Show working copy
          // The commitShortcut ref will be triggered
          // TODO: Could emit a focus event
        }
        break;

      case 'toggle-terminal':
        ui.toggleTerminal();
        break;

      case 'zoom-in':
        useSettings.getState().zoomIn();
        break;

      case 'zoom-out':
        useSettings.getState().zoomOut();
        break;

      case 'zoom-reset':
        useSettings.getState().zoomReset();
        break;

      // Repository menu
      case 'push':
        if (!repoPath) return;
        if (useRepo.getState().busy) {
          toast.info('Push already in progress');
          return;
        }
        await pushOperation({
          path: repoPath,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'menu-repository-push',
        });
        break;

      case 'pull':
        if (!repoPath) return;
        if (useRepo.getState().busy) {
          toast.info('Pull already in progress');
          return;
        }
        await pullOperation({
          path: repoPath,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'menu-repository-pull',
        });
        break;

      case 'fetch':
        if (!repoPath) return;
        if (useRepo.getState().busy) {
          toast.info('Fetch already in progress');
          return;
        }
        await fetchOperation({
          path: repoPath,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'menu-repository-fetch',
        });
        break;

      case 'open-in-terminal':
        ui.toggleTerminal();
        break;

      case 'open-in-finder':
        if (repoPath) {
          await ipc.revealPath(repoPath);
        }
        break;

      case 'open-in-editor':
        if (repoPath) {
          await openInChosenEditor(repoPath, useSettings.getState().externalEditor);
        }
        break;

      case 'view-on-forge': {
        if (!repo) return;
        await viewOnRemoteOperation({
          path: repoPath!,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'menu-repository-view-on-forge',
        });
        break;
      }

      case 'new-worktree':
        ui.openDialog('createWorktree');
        break;

      case 'refresh':
        if (repoPath) {
          await useRepo.getState().refresh();
          await useGraph.getState().reload(repoPath);
          useGraph.getState().selectHome();
        }
        break;

      case 'close-all-tabs': {
        const tabs = ui.repoTabs;
        tabs.forEach((path) => killTerminalSession(path));
        ui.closeAllTabs();
        useRepo.getState().close();
        navigate('/welcome');
        break;
      }

      // Branch menu
      case 'new-branch':
        ui.openDialog('createBranch');
        break;

      case 'rename-branch':
        if (!repo?.headBranch || repo.isDetached) {
          toast.info('Rename needs a checked-out branch');
          return;
        }
        ui.openDialog('rename', repo.headBranch);
        break;

      case 'delete-branch':
        void import('@/features/repository/deleteBranches').then(({ openDeleteBranches }) =>
          openDeleteBranches(async () => {
            if (repoPath) {
              await useRepo.getState().refresh();
              await useGraph.getState().reload(repoPath);
            }
          }),
        );
        break;

      case 'discard-all':
        if (!repoPath) return;
        await confirmDiscardAllChanges(repoPath);
        break;

      case 'stash-changes':
        ui.openDialog('createStash');
        break;

      case 'update-from-default': {
        if (!repoPath || !repo) return;
        const name = defaultBranchName(useRepo.getState().branches);
        if (!name || repo.headBranch === name) {
          toast.info(name ? `Already on ${name}` : 'No default branch (main or master)');
          return;
        }
        try {
          const result = await useUndo.getState().tracked({
            path: repoPath,
            kind: 'merge',
            label: `Update from ${name}`,
            action: () => ipc.merge(repoPath, name, false),
          });
          toastOutcome(result, `Update from ${name} done`);
          await useRepo.getState().refresh();
          await useGraph.getState().reload(repoPath);
        } catch (error) {
          toast.error(
            `Update from ${name} failed: ${(error as { message?: string }).message ?? error}`,
          );
        }
        break;
      }

      case 'compare-to-branch':
        ui.openPalette('compare');
        break;

      case 'merge-branch':
        ui.openPalette('merge');
        break;

      case 'squash-merge':
        ui.openPalette('squashMerge');
        break;

      case 'rebase-branch':
        ui.openPalette('rebase');
        break;

      case 'compare-on-remote': {
        if (!repo) return;
        const { branches, remotes } = useRepo.getState();
        const base = defaultBranchName(branches);
        const head = repo.headBranch;
        if (!base || !head || head === base) {
          toast.info(base ? 'Already on the default branch' : 'No default branch (main or master)');
          return;
        }
        if (remotes.length === 0) {
          toast.error('No remotes configured');
          return;
        }
        const headUpstream = branches.find((b) => !b.isRemote && b.isHead)?.upstream ?? null;
        const remote = pickForgeRemote(remotes, headUpstream);
        const url = webUrl(remote?.url ?? remotes[0].url, { kind: 'compare', base, head });
        if (!url) {
          toast.error('Could not build a compare URL');
          return;
        }
        await openExternal(url);
        break;
      }

      case 'preview-pr': {
        if (!repo?.headOid || !repo.headBranch) return;
        const { branches } = useRepo.getState();
        const baseName = defaultBranchName(branches);
        const base = branches.find((b) => !b.isRemote && b.name === baseName);
        if (!baseName || !base || repo.headBranch === baseName) {
          toast.info(
            baseName ? 'Already on the default branch' : 'No default branch (main or master)',
          );
          return;
        }
        ui.openRangeDiff({
          fromOid: base.targetOid,
          toOid: repo.headOid,
          fromLabel: baseName,
          toLabel: repo.headBranch,
        });
        break;
      }

      case 'create-pr':
        ui.openDialog('createPullRequest');
        break;

      // Help menu
      case 'show-docs':
        await openExternal('https://github.com/noyobo/angkorgit');
        break;

      case 'show-shortcuts':
        // TODO: Could open settings to shortcuts tab
        ui.openDialog('settings');
        break;

      case 'report-issue':
        await openExternal('https://github.com/noyobo/angkorgit/issues/new');
        break;

      case 'show-logs':
        // TODO: Implement log directory reveal
        toast.info('Logs location: check app data directory');
        break;

      default:
        console.warn('Unhandled menu event:', event);
    }
  } catch (error) {
    toast.error(`Menu action failed: ${(error as { message?: string }).message ?? error}`);
  }
}
