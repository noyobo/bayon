import {
  applyAccent,
  applyTheme,
  Spinner,
  TooltipProvider,
  themeBase,
  themeForSystem,
} from '@angkorgit/design-system';
import { lazy, type ReactNode, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { useNav } from '@/app/nav';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FocusRingOverlay } from '@/components/FocusRingOverlay';
import { type CliRequest, ipc, listen, showMainWindow } from '@/core/ipc';
import { handleMenuEvent } from '@/features/menu/menuHandler';
import { RepositoryPage } from '@/features/repository/RepositoryPage';
import { startupRepositoryPath, useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { type ClonePreset, useUi } from '@/features/ui/store';
import { useAfterPaint } from '@/shared/idle';
import { installToastCopy } from '@/shared/toastCopy';
import { useShortcuts } from '@/shared/useShortcuts';
import { logFirstPaint, rememberWindowChrome, syncWindowChrome } from './bootTheme';

const AppOverlays = lazy(() => import('./overlays').then((m) => ({ default: m.AppOverlays })));
const WelcomePage = lazy(() =>
  import('@/features/repository/WelcomePage').then((m) => ({ default: m.WelcomePage })),
);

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
  const { repo, opening, provisional } = useRepo.getState();
  // The boot tip already set `repo` so the panes can paint; it is not a finished open.
  if (!provisional && (opening === path || repo?.path === path)) return true;
  try {
    await useRepo.getState().open(path);
    return true;
  } catch (error) {
    toast.error(`Could not open repository: ${(error as { message?: string }).message ?? error}`);
    return false;
  }
}

function Shell({ pendingClone }: { pendingClone: ClonePreset | null }) {
  const page = useNav((s) => s.page);
  const navigate = useNav((s) => s.go);

  useEffect(() => {
    if (!pendingClone) return;
    useUi.getState().openDialog('clone', pendingClone);
  }, [pendingClone]);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void listen('menu-event', (eventId) => {
      void handleMenuEvent(eventId as any, navigate);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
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
      {page === '/welcome' ? <WelcomePage /> : <RepositoryPage />}
    </Suspense>
  );
}

function AppChrome({ children }: { children: ReactNode }) {
  const afterPaint = useAfterPaint();
  return (
    <>
      <div className="h-full">
        <ErrorBoundary>{children}</ErrorBoundary>
      </div>
      <FocusRingOverlay />
      {afterPaint ? (
        <Suspense fallback={null}>
          <AppOverlays />
        </Suspense>
      ) : null}
    </>
  );
}

export function App() {
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const followSystem = useSettings((s) => s.followSystem);
  const themePairId = useSettings((s) => s.themePairId);
  const sshKeyPath = useSettings((s) => s.sshKeyPath);
  const sshUseAgent = useSettings((s) => s.sshUseAgent);
  const useCredentialHelper = useSettings((s) => s.useCredentialHelper);
  const hintsSuspended = useUi((s) => s.hintsSuspended);
  const [startupEntry, setStartupEntry] = useState<StartupEntry | null>(() => {
    if (!useRepo.getState().provisional) return null;
    useNav.setState({ page: '/repo' });
    return '/repo';
  });
  const [startupSettled, setStartupSettled] = useState(false);
  const [pendingClone, setPendingClone] = useState<ClonePreset | null>(null);
  const repoReady = useRepo((s) => s.repo !== null);

  const enter = (page: StartupEntry) => {
    useNav.setState({ page });
    setStartupEntry(page);
  };

  // The window is already up (window_boot showed it at the restored size); this
  // raises and focuses it now that the shell is on screen.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void showMainWindow();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // Hand the screen over once the real chrome is committed. A tip frame is already
  // that chrome; Welcome still waits until startup settles.
  useLayoutEffect(() => {
    if (repoReady || startupSettled) logFirstPaint(startupEntry ?? 'unknown');
  }, [repoReady, startupSettled, startupEntry]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        // Two independent reads: one round trip, not two, before git can start.
        const [, request] = await Promise.all([
          useRepo
            .getState()
            .loadRecents()
            .catch(() => undefined),
          ipc.cliPendingOpen(),
        ]);
        if (cancelled) return;
        if (request?.kind === 'clone') {
          setPendingClone({ url: request.url, into: request.into, branch: request.branch });
          enter('/welcome');
          return;
        }

        const tipPath = useRepo.getState().provisional ? useRepo.getState().repo?.path : null;
        const path =
          request?.kind === 'open'
            ? request.path
            : (tipPath ??
              startupRepositoryPath(useRepo.getState().recents, useUi.getState().repoTabs));
        if (!path) {
          enter('/welcome');
          return;
        }
        // Start the open first: it marks the repo as opening synchronously, so the
        // workspace mounts against it instead of bouncing to Welcome. Then mount —
        // the panes paint as soon as HEAD lands, not after every ref list.
        // A failed open leaves no repo, and RepositoryPage's own guard redirects.
        const opened = openRepository(path);
        enter('/repo');
        await opened;
      } catch {
        if (!cancelled) enter('/welcome');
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
    <TooltipProvider
      delayDuration={400}
      skipDelayDuration={300}
      disableHoverableContent
      suspendHints={hintsSuspended}
    >
      {startupEntry ? (
        <AppChrome>
          <Shell pendingClone={pendingClone} />
        </AppChrome>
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
  );
}
