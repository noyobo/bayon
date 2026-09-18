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
import { type ReactNode, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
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
import { type CliRequest, ipc, listen, showMainWindow } from '@/core/ipc';
import { handleMenuEvent } from '@/features/menu/menuHandler';
import { BranchSwitchPromptHost } from '@/features/repository/branchSwitch';
import { RepositoryPage } from '@/features/repository/RepositoryPage';
import { startupRepositoryPath, useRepo } from '@/features/repository/store';
import { WelcomePage } from '@/features/repository/WelcomePage';
import { useSettings } from '@/features/settings/store';
import { type ClonePreset, useUi } from '@/features/ui/store';
import { installToastCopy } from '@/shared/toastCopy';
import { useShortcuts } from '@/shared/useShortcuts';
import { dismissBootShell, rememberWindowChrome, syncWindowChrome } from './bootTheme';

installToastCopy();

type StartupEntry = '/repo' | '/welcome';

function StartupSpinner() {
  return (
    <div className="flex h-full items-center justify-center bg-background">
      <Spinner className="size-5" />
    </div>
  );
}

async function openRepository(path: string): Promise<boolean> {
  const { repo, opening } = useRepo.getState();
  if (opening === path || repo?.path === path) return true;
  try {
    await useRepo.getState().open(path);
    return true;
  } catch (error) {
    toast.error(`Could not open repository: ${(error as { message?: string }).message ?? error}`);
    return false;
  }
}

function Shell({ pendingClone }: { pendingClone: ClonePreset | null }) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!pendingClone) return;
    useUi.getState().openDialog('clone', pendingClone);
  }, [pendingClone]);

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
    const openFromCli = async (path: string) => {
      const ok = await openRepository(path);
      if (cancelled) return;
      if (ok) navigate('/repo', { replace: true });
      else navigate('/welcome', { replace: true });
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
  }, [navigate]);

  return (
    <Suspense fallback={<StartupSpinner />}>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/repo" element={<RepositoryPage />} />
        <Route path="*" element={<StartupFallback />} />
      </Routes>
    </Suspense>
  );
}

function StartupFallback() {
  const repo = useRepo((s) => s.repo);
  return <Navigate to={repo ? '/repo' : '/welcome'} replace />;
}

function AppChrome({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="h-full">
        <ErrorBoundary>{children}</ErrorBoundary>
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
    </>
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
  const [startupEntry, setStartupEntry] = useState<StartupEntry | null>(null);
  const [startupSettled, setStartupSettled] = useState(false);
  const [pendingClone, setPendingClone] = useState<ClonePreset | null>(null);
  const repoReady = useRepo((s) => s.repo !== null);

  // The window is already up (window_boot showed it at the restored size); this
  // raises and focuses it now that the shell is on screen.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void showMainWindow();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // Hand the screen over from the boot shell only once the real chrome is committed.
  useLayoutEffect(() => {
    if (repoReady || startupSettled) dismissBootShell();
  }, [repoReady, startupSettled]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await useRepo
          .getState()
          .loadRecents()
          .catch(() => undefined);
        if (cancelled) return;

        const request = await ipc.cliPendingOpen();
        if (cancelled) return;
        if (request?.kind === 'clone') {
          setPendingClone({ url: request.url, into: request.into, branch: request.branch });
          setStartupEntry('/welcome');
          return;
        }

        const path =
          request?.kind === 'open'
            ? request.path
            : startupRepositoryPath(useRepo.getState().recents, useUi.getState().repoTabs);
        if (!path) {
          setStartupEntry('/welcome');
          return;
        }
        // Start the open first: it marks the repo as opening synchronously, so the
        // workspace mounts against it instead of bouncing to Welcome. Then mount —
        // the panes paint as soon as HEAD lands, not after every ref list.
        // A failed open leaves no repo, and RepositoryPage's own guard redirects.
        const opened = openRepository(path);
        setStartupEntry('/repo');
        await opened;
      } catch {
        if (!cancelled) setStartupEntry('/welcome');
      } finally {
        if (!cancelled) setStartupSettled(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => {
      const target = followSystem ? themeForSystem(theme, themePairId, mediaQuery.matches) : theme;
      applyTheme(document.documentElement, target);
      void syncWindowChrome(target);
      // Committed theme only — the next cold start opens in this canvas.
      rememberWindowChrome(target);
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
          {startupEntry ? (
            <MemoryRouter initialEntries={[startupEntry]}>
              <AppChrome>
                <Shell pendingClone={pendingClone} />
              </AppChrome>
            </MemoryRouter>
          ) : null}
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
