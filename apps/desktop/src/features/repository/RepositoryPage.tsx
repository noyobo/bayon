import { repoGlow } from '@bayon/core';
import { Spinner } from '@bayon/design-system';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNav } from '@/app/nav';
import { StatusBar } from '@/components/StatusBar';
import { TitleBarOverlay } from '@/components/TitleBarOverlay';
import { Toolbar } from '@/components/Toolbar';
import { commitShortcut } from '@/features/commit/commitShortcut';
import { focusOrOpenCommitBox } from '@/features/commit/openCommitBox';
import { clearWorkingCopySelection } from '@/features/commit/useWorkingCopySelection';
import { editorCloseShortcut } from '@/features/editor/editorClose';
import { useGraph } from '@/features/graph/store';
import { useUi } from '@/features/ui/store';
import { WorkspaceLayout } from '@/features/ui/WorkspaceLayout';
import { useRepo } from './store';

const ConflictResolver = lazy(() =>
  import('@/features/conflicts/ConflictResolver').then((m) => ({ default: m.ConflictResolver })),
);
const RepoOverlays = lazy(() =>
  import('./RepoOverlays').then((m) => ({ default: m.RepoOverlays })),
);

import { ipc, listen } from '@/core/ipc';
import { useForge } from '@/features/forge/store';
import { useSettings } from '@/features/settings/store';
import { killTerminalSession } from '@/features/terminal/sessions';
import { useAfterPaint, whenIdle } from '@/shared/idle';
import { flashMenu } from '@/shared/menuFlash';
import { useShortcuts } from '@/shared/useShortcuts';
import { basename } from '@/shared/utils';
import { fetchRemotes } from './fetchRemotes';

const OVERLAY_SHOW_DELAY = 250;
const OVERLAY_MIN_VISIBLE = 450;

function useRepoLoadingOverlay(): boolean {
  // The tip frame is already the workspace. Covering it with the draw-on logo
  // was a second paint. Only a switch to a repo that is not on screen waits.
  const active = useRepo((s) => s.opening !== null && !s.provisional && s.repo?.path !== s.opening);
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);
  useEffect(() => {
    if (active) {
      if (visible) return;
      const timer = window.setTimeout(() => {
        shownAt.current = Date.now();
        setVisible(true);
      }, OVERLAY_SHOW_DELAY);
      return () => window.clearTimeout(timer);
    }
    if (!visible) return;
    const remaining = Math.max(0, OVERLAY_MIN_VISIBLE - (Date.now() - shownAt.current));
    const timer = window.setTimeout(() => setVisible(false), remaining);
    return () => window.clearTimeout(timer);
  }, [active, visible]);
  return visible;
}

/** Canvas wash from the top-left. Uncomment `<RepoGlow name={repo.name} />` in the page to paint it. */
export function RepoGlow({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      data-repo-glow=""
      className="pointer-events-none fixed inset-0 -z-10"
      style={{ background: repoGlow(name) }}
    />
  );
}

function RepoLoadingOverlay() {
  const visible = useRepoLoadingOverlay();
  const opening = useRepo((s) => s.opening);
  const repoName = useRepo((s) => s.repo?.name ?? '');
  if (!visible) return null;
  const name = opening ? basename(opening) : repoName;
  return (
    <div className="animate-fade-in absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-chrome-background-95 backdrop-blur-sticky">
      <Spinner className="size-5" />
      {name && <span className="max-w-md truncate text-sm text-muted">Opening {name}…</span>}
    </div>
  );
}

export function RepositoryPage() {
  const repo = useRepo((s) => s.repo);
  const opening = useRepo((s) => s.opening);
  const busy = useRepo((s) => s.busy);
  const refresh = useRepo((s) => s.refresh);
  const reload = useGraph((s) => s.reload);
  const navigate = useNav((s) => s.go);
  const toggleTerminal = useUi((s) => s.toggleTerminal);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const conflictFile = useUi((s) => s.conflictFile);
  const closeRangeDiff = useUi((s) => s.closeRangeDiff);
  const afterPaint = useAfterPaint();

  const repoPath = repo?.path ?? null;
  const lastRepoPath = useRef<string | null>(null);

  useEffect(() => {
    if (repoPath || opening) return;
    navigate('/welcome', { replace: true });
  }, [repoPath, opening, navigate]);

  useEffect(() => {
    if (!repoPath) return;
    // Tip Frame already selected HEAD (or WIP). Clearing on every mount left the
    // File dock empty until a manual click. Only reset selection when switching
    // to a different repository.
    const switched = lastRepoPath.current !== null && lastRepoPath.current !== repoPath;
    lastRepoPath.current = repoPath;
    const ui = useUi.getState();
    if (switched) {
      useGraph.getState().select(null);
      ui.closeCenterDiff();
      clearWorkingCopySelection();
    }
    ui.closeBrowserView();
    ui.closeEditor();
    ui.openConflict(null);
    void useGraph.getState().open(repoPath);

    let unlisten: (() => void) | undefined;
    let cancelled = false;
    let refreshing = false;
    let pending = false;
    let refsFingerprint: string | null = null;
    const stillCurrent = () => !cancelled && useRepo.getState().repo?.path === repoPath;
    void ipc
      .refFingerprint(repoPath)
      .then((fingerprint) => {
        if (stillCurrent() && refsFingerprint === null) refsFingerprint = fingerprint;
      })
      .catch(() => undefined);
    const handleChange = async () => {
      const graph = useGraph.getState();
      // Like Desktop's persistent Changes section, an external HEAD update must not
      // let a delayed Graph → Inspector follow replace the active Working Copy.
      if (graph.selectedOid === null) graph.select(null);
      if (refreshing) {
        pending = true;
        return;
      }
      refreshing = true;
      try {
        do {
          pending = false;
          if (!stillCurrent()) return;
          const fingerprint = await ipc.refFingerprint(repoPath);
          if (!stillCurrent()) return;
          const refsChanged = refsFingerprint !== fingerprint;
          refsFingerprint = fingerprint;
          if (refsChanged) {
            await useRepo.getState().refresh();
            if (!stillCurrent()) return;
            await useGraph.getState().reload(repoPath);
          } else {
            await useRepo.getState().refreshStatus();
          }
        } while (pending && stillCurrent());
      } finally {
        refreshing = false;
      }
    };
    void ipc.watchRepo(repoPath);
    void listen('repo-changed', () => {
      void handleChange().catch(() => undefined);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      unlisten?.();
      void ipc.watchStop();
    };
    // `opening` must not be here — flipping it on open/close re-bound the watcher
    // and double-unlisten'd Tauri's event map during Tip Frame startup.
  }, [repoPath, navigate]);

  const repoRemotes = useRepo((s) => s.remotes);
  const repoBranches = useRepo((s) => s.branches);
  const forgeKey =
    repoRemotes.length === 0
      ? ''
      : `${repoRemotes.map((r) => `${r.name}=${r.url}`).join(',')}|${repoBranches.find((b) => !b.isRemote && b.isHead)?.upstream ?? ''}`;
  const showPullRequests = useSettings((s) => s.showPullRequests);
  useEffect(() => {
    if (repoPath && forgeKey && showPullRequests) void useForge.getState().load();
    else useForge.getState().reset();
  }, [repoPath, forgeKey, showPullRequests]);

  const settingsOpen = useUi((s) => s.dialog === 'settings');
  const settingsWasOpen = useRef(false);
  useEffect(() => {
    if (settingsOpen) {
      settingsWasOpen.current = true;
      return;
    }
    if (!settingsWasOpen.current) return;
    settingsWasOpen.current = false;
    if (repoPath && forgeKey && showPullRequests && !useForge.getState().hasAccount) {
      void useForge.getState().load(true);
    }
  }, [settingsOpen, repoPath, forgeKey, showPullRequests]);

  const autoFetchMinutes = useSettings((s) => s.autoFetchMinutes);
  const autoFetchRemotes = useRepo((s) => s.remotes.map((remote) => remote.name).join('\n'));
  useEffect(() => {
    if (!repoPath || !autoFetchMinutes || !autoFetchRemotes) return;
    let fetching = false;
    let lastFetch = 0;
    const tick = async () => {
      if (fetching || document.hidden) return;
      if (Date.now() - lastFetch < 30_000) return;
      const state = useRepo.getState();
      if (state.busy || state.repo?.path !== repoPath) return;
      const remoteNames = state.remotes.map((remote) => remote.name);
      if (remoteNames.length === 0) return;
      fetching = true;
      lastFetch = Date.now();
      try {
        // Auto-fetch is a pure background fetch: it updates remote-tracking refs
        // only and never touches the index, worktree, or HEAD, so it must not
        // claim the manual network-operation lock (a pull should not be blocked
        // by "Auto fetch is already in progress"). The `state.busy` check above
        // still lets it yield to a manual operation, and `fetching` guards reentry.
        const result = await fetchRemotes(remoteNames, (name) =>
          ipc.fetch(repoPath, name, true, false),
        );
        if (useRepo.getState().repo?.path === repoPath) {
          useRepo.getState().setFetchFailures(result.failed.map(({ name }) => name));
        }
        if (result.succeeded.length === 0) lastFetch = Date.now() + 4 * 60_000;
      } catch {
        lastFetch = Date.now() + 4 * 60_000;
      } finally {
        fetching = false;
      }
    };
    const id = window.setInterval(() => void tick(), autoFetchMinutes * 60_000);
    const onFocus = () => void tick();
    // The first fetch is network plus a repo lock; on a cold start it must queue behind
    // the panes, and the focus we take at launch must not jump the queue either.
    const cancelIdle = whenIdle(() => {
      window.addEventListener('focus', onFocus);
      void tick();
    }, 2000);
    return () => {
      cancelIdle();
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [repoPath, autoFetchMinutes, autoFetchRemotes]);

  const refreshAll = async () => {
    if (!repo) return;
    await refresh();
    await reload(repo.path);
    useGraph.getState().keepSelection();
  };

  useShortcuts([
    // Command palette - Desktop uses Cmd+K style
    { combo: 'mod+k', handler: () => setPaletteOpen(true) },

    // Panels palette - Go to Panel
    {
      combo: 'mod+shift+/',
      allowInTerminal: true,
      handler: () => useUi.getState().setPanelsOpen(true),
    },

    // View toggles - Desktop-aligned shortcuts
    { combo: 'mod+b', handler: () => useUi.getState().setBranchSwitcherOpen(true) },
    {
      combo: 'ctrl+`',
      allowInTerminal: true,
      handler: () => {
        flashMenu('terminal');
        toggleTerminal();
      },
    },

    // Commit flow - Desktop-aligned
    { combo: 'mod+g', handler: () => focusOrOpenCommitBox() }, // Focus commit summary / open commit box dialog

    // View on forge - git-open equivalent (Desktop: Cmd+Shift+G)
    {
      combo: 'mod+shift+g',
      handler: async () => {
        if (!repo) return;
        const { viewOnRemoteOperation } = await import('./operations');
        await viewOnRemoteOperation({
          path: repo.path,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'keyboard-shortcut',
        });
      },
    },

    // Tab management - Bayon multi-repo feature
    // EXCEPTION: Keep Cmd+1-9 for tab switching (core Bayon feature)
    // EXCEPTION: Close All Tabs stays on Cmd+Shift+W (explicit product decision)
    {
      combo: 'mod+shift+w',
      handler: () => {
        const tabs = useUi.getState().repoTabs;
        tabs.forEach((path) => killTerminalSession(path));
        useUi.getState().closeAllTabs();
        useRepo.getState().close();
        navigate('/welcome');
      },
    },

    // Repository actions
    {
      combo: 'mod+r',
      handler: () => {
        flashMenu('refresh');
        void refreshAll();
      },
    },
    { combo: 'mod+enter', handler: () => commitShortcut.current?.() }, // Commit when focused

    // Repository sync operations - Desktop-aligned
    {
      combo: 'mod+p',
      handler: async () => {
        if (!repo || busy) return;
        flashMenu('push');
        const { pushOperation } = await import('./operations');
        await pushOperation({
          path: repo.path,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'keyboard-shortcut',
        });
      },
    },
    {
      combo: 'mod+shift+p',
      handler: async () => {
        if (!repo || busy) return;
        flashMenu('pull');
        const { pullOperation } = await import('./operations');
        await pullOperation({
          path: repo.path,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'keyboard-shortcut',
        });
      },
    },
    {
      combo: 'mod+shift+t',
      handler: async () => {
        if (!repo || busy) return;
        flashMenu('fetch');
        const { fetchOperation } = await import('./operations');
        await fetchOperation({
          path: repo.path,
          branches: useRepo.getState().branches,
          remotes: useRepo.getState().remotes,
          source: 'keyboard-shortcut',
        });
      },
    },

    // Branch operations - Desktop-aligned (dialogs fill the screen — no menu flash)
    {
      combo: 'mod+shift+n',
      handler: () => useUi.getState().openDialog('createBranch'),
    },
    {
      combo: 'mod+shift+s',
      handler: () => useUi.getState().openDialog('createStash'),
    },

    // Settings - Desktop-aligned
    {
      combo: 'mod+,',
      allowInTerminal: true,
      handler: () => useUi.getState().openDialog('settings'),
    },

    // Escape - close overlays
    {
      combo: 'escape',
      handler: () => {
        const ui = useUi.getState();
        if (ui.conflictFile) return;
        if (ui.centerEditor) editorCloseShortcut.current?.();
        else if (ui.rangeDiff) closeRangeDiff();
        else if (ui.browserView) ui.closeBrowserView();
        else if (ui.multiDiff) return;
        else if (ui.fileView?.kind === 'preview') ui.closeFilePreview();
        else if (ui.fileView?.kind === 'history') ui.closeFileHistory();
        else if (ui.fileView?.kind === 'blame') ui.closeBlame();
      },
    },
  ]);

  if (!repo) {
    if (opening) {
      return (
        <div className="flex h-full items-center justify-center bg-background">
          <Spinner className="size-5" />
        </div>
      );
    }
    return null;
  }

  return (
    <div className="flex h-full flex-col">
      {/* <RepoGlow name={repo.name} /> */}
      <TitleBarOverlay />
      <Toolbar onRefresh={refreshAll} />
      <div className="relative min-h-0 flex-1">
        <RepoLoadingOverlay />
        <WorkspaceLayout repoPath={repo.path} />
      </div>
      <StatusBar />

      {afterPaint && (
        <Suspense fallback={null}>
          <RepoOverlays onRefresh={refreshAll} />
        </Suspense>
      )}
      {conflictFile && (
        <Suspense fallback={null}>
          <ConflictResolver key={conflictFile} file={conflictFile} onResolved={refreshAll} />
        </Suspense>
      )}
    </div>
  );
}
