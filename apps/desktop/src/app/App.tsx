import {
  applyAccent,
  applyTheme,
  FocusProvider,
  Spinner,
  TooltipProvider,
  themeBase,
  themeForSystem,
} from '@angkorgit/design-system';
import { MotionConfig } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { ConfirmHost } from '@/components/confirm';
import { DeleteBranchesHost } from '@/components/deleteBranchesDialog';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FocusRingOverlay } from '@/components/FocusRingOverlay';
import { ManageStashesPanel } from '@/components/ManageStashesPanel';
import { ManageTagsPanel } from '@/components/ManageTagsPanel';
import { ManageWorktreesPanel } from '@/components/ManageWorktreesPanel';
import { PanelsDialog } from '@/components/PanelsDialog';
import { ProfilePromptHost } from '@/components/profilePrompt';
import { RecentReposDialog } from '@/components/RecentReposDialog';
import { SwitchBranchPanel } from '@/components/SwitchBranchPanel';
import { StaleLocalsHost } from '@/components/staleLocalsDialog';
import { WelcomePage } from '@/features/repository/WelcomePage';

const RepositoryPage = lazy(() =>
  import('@/features/repository/RepositoryPage').then((m) => ({ default: m.RepositoryPage })),
);

import { type CliRequest, ipc, listen } from '@/core/ipc';
import { handleMenuEvent } from '@/features/menu/menuHandler';
import { BranchSwitchPromptHost } from '@/features/repository/branchSwitch';
import { startupRepositoryPath, useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { type ClonePreset, useUi } from '@/features/ui/store';
import { installToastCopy } from '@/shared/toastCopy';
import { useShortcuts } from '@/shared/useShortcuts';

installToastCopy();

function Shell() {
  const loadRecents = useRepo((s) => s.loadRecents);
  const navigate = useNavigate();
  const [startupReady, setStartupReady] = useState(false);

  // Menu event listener
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen('menu-event', (eventId) => {
      void handleMenuEvent(eventId as any, navigate);
    }).then((fn) => (unlisten = fn));
    return () => unlisten?.();
  }, [navigate]);

  useShortcuts([
    { combo: 'mod+=', handler: () => useSettings.getState().zoomIn(), allowInInput: true },
    { combo: 'mod+shift+=', handler: () => useSettings.getState().zoomIn(), allowInInput: true },
    { combo: 'mod+-', handler: () => useSettings.getState().zoomOut(), allowInInput: true },
    { combo: 'mod+0', handler: () => useSettings.getState().zoomReset(), allowInInput: true },
    { combo: 'mod+shift+/', handler: () => useUi.getState().setPanelsOpen(true) },
  ]);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    const openClone = (preset: ClonePreset) => {
      useUi.getState().openDialog('clone', preset);
      navigate('/welcome', { replace: true });
    };
    const goHome = () => {
      navigate(useRepo.getState().repo ? '/repo' : '/welcome', { replace: true });
    };
    const openFromCli = (path: string) => {
      const { repo, opening } = useRepo.getState();
      if (opening === path || repo?.path === path) {
        navigate('/repo');
        return Promise.resolve();
      }
      return useRepo
        .getState()
        .open(path)
        .then(() => navigate('/repo'))
        .catch((error) => {
          toast.error(
            `Could not open repository: ${(error as { message?: string }).message ?? error}`,
          );
        });
    };
    const runCli = (request: CliRequest) => {
      if (request.kind === 'open') return openFromCli(request.path);
      openClone({
        url: request.url,
        into: request.into,
        branch: request.branch,
      });
      return Promise.resolve();
    };
    void loadRecents()
      .catch(() => undefined)
      .then(() => ipc.cliPendingOpen())
      .then((request) => {
        if (request) return runCli(request);
        const path = startupRepositoryPath(useRepo.getState().recents, useUi.getState().repoTabs);
        return path ? openFromCli(path) : undefined;
      })
      .catch(() => undefined)
      .finally(() => {
        if (cancelled) return;
        if (!useRepo.getState().opening) goHome();
        setStartupReady(true);
      });
    void listen('cli-request', (payload) => {
      const request = payload as CliRequest | null;
      if (request?.kind === 'open' || request?.kind === 'clone') void runCli(request);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    const updateTimer = setTimeout(() => {
      void import('@/features/updater/check').then(({ checkForUpdates }) =>
        checkForUpdates({ silent: true }),
      );
    }, 5000);
    return () => {
      cancelled = true;
      unlisten?.();
      clearTimeout(updateTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!startupReady) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <Spinner className="size-5" />
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center bg-background">
          <Spinner className="size-5" />
        </div>
      }
    >
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/repo" element={<RepositoryPage />} />
        <Route path="*" element={<WelcomePage />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const followSystem = useSettings((s) => s.followSystem);
  const themePairId = useSettings((s) => s.themePairId);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const sshKeyPath = useSettings((s) => s.sshKeyPath);
  const sshUseAgent = useSettings((s) => s.sshUseAgent);
  const useCredentialHelper = useSettings((s) => s.useCredentialHelper);
  const hintsSuspended = useUi((s) => s.hintsSuspended);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => {
      const target = followSystem ? themeForSystem(theme, themePairId, mediaQuery.matches) : theme;
      applyTheme(document.documentElement, target);
      if (followSystem && target !== theme) useSettings.setState({ theme: target });
    };
    syncTheme();
    if (!followSystem) return;
    mediaQuery.addEventListener('change', syncTheme);
    return () => mediaQuery.removeEventListener('change', syncTheme);
  }, [followSystem, theme, themePairId]);

  useEffect(() => {
    applyAccent(document.documentElement, accent);
  }, [accent]);

  useEffect(() => {
    void ipc.setCredentialPrefs(sshKeyPath.trim() || null, sshUseAgent, useCredentialHelper);
  }, [sshKeyPath, sshUseAgent, useCredentialHelper]);

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))
        return;
      e.preventDefault();
    };
    document.addEventListener('contextmenu', onContextMenu);
    return () => document.removeEventListener('contextmenu', onContextMenu);
  }, []);

  return (
    <FocusProvider targetDocument={document}>
      <MotionConfig reducedMotion={reduceMotion ? 'always' : 'never'}>
        <TooltipProvider
          delayDuration={400}
          skipDelayDuration={300}
          disableHoverableContent
          suspendHints={hintsSuspended}
        >
          <MemoryRouter initialEntries={['/']}>
            <div className="h-full">
              <ErrorBoundary>
                <Shell />
              </ErrorBoundary>
            </div>
            <FocusRingOverlay />
            <ConfirmHost />
            <ProfilePromptHost />
            <StaleLocalsHost />
            <DeleteBranchesHost />
            <RecentReposDialog />
            <BranchSwitchPromptHost />
            <SwitchBranchPanel />
            <ManageTagsPanel />
            <ManageStashesPanel />
            <ManageWorktreesPanel />
            <PanelsDialog />
          </MemoryRouter>
          <Toaster
            position="bottom-left"
            theme={themeBase(theme)}
            closeButton
            gap={8}
            toastOptions={{
              style: {
                background: 'hsl(var(--surface-overlay))',
                border: '1px solid hsl(var(--border))',
                color: 'hsl(var(--foreground))',
                boxShadow: 'var(--shadow-soft)',
                borderRadius: 'var(--radius)',
              },
              classNames: {
                success: '!border-l-[3px] !border-l-success',
                error: '!border-l-[3px] !border-l-danger',
                warning: '!border-l-[3px] !border-l-primary',
                info: '!border-l-[3px] !border-l-info',
              },
            }}
          />
        </TooltipProvider>
      </MotionConfig>
    </FocusProvider>
  );
}
