import { cherryPickOrder, forgeNoun } from '@bayon/core';
import { FocusProvider, useAppFocusFinders } from '@bayon/design-system/focus';
import { Command } from 'cmdk';
import {
  Archive,
  Cloud,
  FileText,
  FolderDown,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GitBranch,
  GitBranchMinus,
  GitBranchPlus,
  GitPullRequest,
  Layers,
  Layers2,
  ListOrdered,
  ListRestart,
  Palette,
  Pencil,
  Settings,
  SquareTerminal,
  Tag as TagIcon,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { focusableRegions } from '@/features/ui/workspaceNavigation';
import { modKey } from '@/shared/utils';
import { PaletteItem, PaletteShell, visiblePaletteItems } from './PaletteShell';
import { TagPlus } from './TagPlus';

interface PanelEntry {
  id: string;
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  action: () => void;
}

export function PanelsDialog() {
  return (
    <FocusProvider targetDocument={document}>
      <PanelsDialogBody />
    </FocusProvider>
  );
}

function PanelsDialogBody() {
  const panelsOpen = useUi((s) => s.panelsOpen);
  const setPanelsOpen = useUi((s) => s.setPanelsOpen);
  const openDialog = useUi((s) => s.openDialog);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const setRecentReposOpen = useUi((s) => s.setRecentReposOpen);
  const { findFirstFocusable } = useAppFocusFinders();
  const [search, setSearch] = useState('');

  const focusWorkspaceRegion = (id: string, reveal?: () => void) => {
    setPanelsOpen(false);
    reveal?.();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const region = document.querySelector<HTMLElement>(`[data-focus-region-id="${id}"]`);
        (findFirstFocusable(region) ?? region)?.focus({ preventScroll: true });
      });
    });
  };

  useEffect(() => {
    if (panelsOpen) {
      setSearch('');
    }
  }, [panelsOpen]);

  const selectedCount = useGraph((s) => s.selectedOids.length);
  const previewSurface = useUi((s) => s.previewSurface);
  const multiDiffOpen = useUi((s) => s.multiDiff != null);
  const regions = focusableRegions(previewSurface, multiDiffOpen);
  const hideGraphFocus = !regions.includes('graph');
  const hideInspectorFocus = !regions.includes('inspector');
  const prNoun = forgeNoun(useForge((s) => s.remote?.kind ?? null));

  const panels: PanelEntry[] = [
    {
      id: 'command-palette',
      icon: <Palette />,
      label: 'Command Palette',
      shortcut: 'K',
      action: () => {
        setPanelsOpen(false);
        setPaletteOpen(true);
      },
    },
    ...(hideGraphFocus
      ? []
      : [
          {
            id: 'focus-graph',
            icon: <ListOrdered />,
            label: 'Focus Graph',
            action: () => focusWorkspaceRegion('graph'),
          } satisfies PanelEntry,
        ]),
    ...(hideInspectorFocus
      ? []
      : [
          {
            id: 'focus-inspector',
            icon: <Layers />,
            label: 'Focus Inspector',
            action: () => focusWorkspaceRegion('inspector'),
          } satisfies PanelEntry,
        ]),
    {
      id: 'focus-file-view',
      icon: <FileText />,
      label: 'Focus File view',
      action: () => focusWorkspaceRegion('file-view'),
    },
    {
      id: 'focus-terminal',
      icon: <SquareTerminal />,
      label: 'Focus Terminal',
      action: () =>
        focusWorkspaceRegion('terminal', () => {
          const ui = useUi.getState();
          if (!ui.terminalOpen) ui.toggleTerminal();
        }),
    },
    {
      id: 'recent-repos',
      icon: <FolderOpen />,
      label: 'Open Repository / Recent repositories',
      shortcut: 'O',
      action: () => {
        setPanelsOpen(false);
        setRecentReposOpen(true);
      },
    },
    {
      id: 'settings',
      icon: <Settings />,
      label: 'Settings',
      shortcut: ',',
      action: () => {
        setPanelsOpen(false);
        openDialog('settings');
      },
    },
    {
      id: 'switch-branch',
      icon: <GitBranch />,
      label: 'Switch branch…',
      shortcut: 'B',
      action: () => {
        setPanelsOpen(false);
        useUi.getState().setBranchSwitcherOpen(true);
      },
    },
    {
      id: 'create-branch',
      icon: <GitBranchPlus />,
      label: 'Create branch…',
      action: () => {
        setPanelsOpen(false);
        openDialog('createBranch');
      },
    },
    {
      id: 'rename-branch',
      icon: <Pencil />,
      label: 'Rename branch…',
      action: () => {
        setPanelsOpen(false);
        openDialog('rename', useRepo.getState().repo?.headBranch ?? '');
      },
    },
    {
      id: 'delete-branches',
      icon: <GitBranchMinus />,
      label: 'Delete branches…',
      action: () => {
        setPanelsOpen(false);
        void import('@/features/repository/deleteBranches').then(({ openDeleteBranches }) => {
          void openDeleteBranches(() => Promise.resolve());
        });
      },
    },
    {
      id: 'create-tag',
      icon: <TagPlus />,
      label: 'Create tag…',
      action: () => {
        setPanelsOpen(false);
        openDialog('createTag');
      },
    },
    {
      id: 'manage-tags',
      icon: <TagIcon />,
      label: 'Manage tags…',
      action: () => {
        setPanelsOpen(false);
        useUi.getState().setTagsPanelOpen(true);
      },
    },
    {
      id: 'manage-stashes',
      icon: <Layers2 />,
      label: 'Manage stashes…',
      action: () => {
        setPanelsOpen(false);
        useUi.getState().setStashesPanelOpen(true);
      },
    },
    {
      id: 'create-stash',
      icon: <Archive />,
      label: 'Stash changes…',
      action: () => {
        setPanelsOpen(false);
        openDialog('createStash');
      },
    },
    {
      id: 'create-worktree',
      icon: <FolderPlus />,
      label: 'New worktree…',
      action: () => {
        setPanelsOpen(false);
        openDialog('createWorktree');
      },
    },
    {
      id: 'manage-worktrees',
      icon: <FolderTree />,
      label: 'Manage worktrees…',
      action: () => {
        setPanelsOpen(false);
        useUi.getState().setWorktreesPanelOpen(true);
      },
    },
    {
      id: 'interactive-rebase',
      icon: <ListOrdered />,
      label: 'Interactive rebase…',
      action: () => {
        setPanelsOpen(false);
        openDialog('interactiveRebase');
      },
    },
    {
      id: 'cherry-pick',
      icon: <ListRestart />,
      label: 'Cherry-pick…',
      disabled: selectedCount === 0,
      action: () => {
        setPanelsOpen(false);
        const { selectedOids, commits } = useGraph.getState();
        const oids = cherryPickOrder(selectedOids, commits);
        if (oids.length === 0) return;
        openDialog('cherryPick', oids.length === 1 ? oids[0] : { oids });
      },
    },
    {
      id: 'create-pr',
      icon: <GitPullRequest />,
      label: `Create ${prNoun}…`,
      action: () => {
        setPanelsOpen(false);
        openDialog('createPullRequest');
      },
    },
    {
      id: 'clone',
      icon: <FolderDown />,
      label: 'Clone repository…',
      action: () => {
        setPanelsOpen(false);
        openDialog('clone');
      },
    },
    {
      id: 'edit-remotes',
      icon: <Cloud />,
      label: 'Edit remotes…',
      action: () => {
        setPanelsOpen(false);
        openDialog('editRemotes');
      },
    },
  ];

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
    if (!panelsOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        e.stopPropagation();
        const index = parseInt(e.key) - 1;
        const items = visiblePaletteItems(document.querySelector('[data-panels-open]'));
        const item = items[index];
        if (item) item.click();
      }

      // Tab navigation: input to first item, or between items
      if (e.key === 'Tab') {
        const items = visiblePaletteItems(document.querySelector('[data-panels-open]'));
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
  }, [panelsOpen]);

  return (
    <PaletteShell
      open={panelsOpen}
      onOpenChange={setPanelsOpen}
      numbered
      label="Go to Panel"
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Find a panel or dialog…"
      headerIcon={<Layers />}
      dataAttribute="data-panels-open"
      onSearchKeyDown={handleSearchKeyDown}
    >
      <Command.Empty className="py-8 text-center text-sm text-faint">
        No panels match.
      </Command.Empty>
      <Command.Group heading="Panels &amp; Dialogs">
        {panels.map((panel) => (
          <PaletteItem
            key={panel.id}
            icon={panel.icon}
            label={panel.label}
            hint={panel.shortcut ? `${modKey()}${panel.shortcut}` : undefined}
            disabled={panel.disabled}
            onSelect={panel.action}
          />
        ))}
      </Command.Group>
    </PaletteShell>
  );
}
