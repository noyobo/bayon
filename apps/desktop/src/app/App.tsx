import {
  applyAccent,
  applyChrome,
  applyTheme,
  Spinner,
  TooltipProvider,
  themeBase,
  themeForSystem,
} from '@bayon/design-system';
import { lazy, type ReactNode, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { useNav } from '@/app/nav';
import { resolveStartupOpen } from '@/app/startupOpen';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  type CliRequest,
  ipc,
  isTauri,
  listen,
  listenPostHookWarnings,
  showMainWindow,
} from '@/core/ipc';
import { useEditCommands } from '@/features/diff/interaction/selectAllKey';
import { RepositoryPage } from '@/features/repository/RepositoryPage';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { closeActiveTab } from '@/features/ui/closeActiveTab';
import { type ClonePreset, useUi } from '@/features/ui/store';
import { useMissingRepoTabs } from '@/features/ui/useMissingRepoTabs';
import { installEscapeClearsField } from '@/shared/escapeClearsField';
import { useAfterPaint } from '@/shared/idle';
import { isTerminalInput } from '@/shared/terminalInput';
import { installToastCopy } from '@/shared/toastCopy';
import { useShortcuts } from '@/shared/useShortcuts';
import { isMac } from '@/shared/utils';
import { flushBootLayout } from './bootLayout';
import { logFirstPaint, rememberWindowChrome, syncWindowChrome } from './bootTheme';
import { releaseToSystemTheme } from './systemScheme';

const AppOverlays = lazy(() => import('./overlays').then((m) => ({ default: m.AppOverlays })));
const WelcomePage = lazy(() =>
  import('@/features/repository/WelcomePage').then((m) => ({ default: m.WelcomePage })),
);

installToastCopy();
installEscapeClearsField();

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
  useMissingRepoTabs();

  useEffect(() => {
    if (!pendingClone) return;
    useUi.getState().openDialog('clone', pendingClone);
  }, [pendingClone]);

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void listen('menu-event', (eventId) => {
      void import('@/features/menu/menuHandler').then(({ handleMenuEvent }) =>
        handleMenuEvent(eventId as never, navigate),
      );
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [navigate]);

  useEditCommands();
  useEffect(() => {
    const onClose = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        (!isMac && isTerminalInput(event.target)) ||
        event.key.toLowerCase() !== 'w' ||
        event.shiftKey ||
        event.altKey ||
        (isMac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) closeActiveTab();
    };
    window.addEventListener('keydown', onClose, true);
    return () => window.removeEventListener('keydown', onClose, true);
  }, []);
  useShortcuts([
    {
      combo: 'mod+=',
      handler: () => useSettings.getState().zoomIn(),
      allowInInput: true,
      allowInTerminal: true,
    },
    {
      combo: 'mod+shift+=',
      handler: () => useSettings.getState().zoomIn(),
      allowInInput: true,
      allowInTerminal: true,
    },
    {
      combo: 'mod+-',
      handler: () => useSettings.getState().zoomOut(),
      allowInInput: true,
      allowInTerminal: true,
    },
    {
      combo: 'mod+0',
      handler: () => useSettings.getState().zoomReset(),
      allowInInput: true,
      allowInTerminal: true,
    },
    {
      combo: 'mod+shift+/',
      allowInTerminal: true,
      handler: () => useUi.getState().setPanelsOpen(true),
    },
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
    const prepareUpdate = () => {
      void import('@/features/updater/check').then(({ checkForUpdates }) =>
        checkForUpdates({ silent: true }),
      );
    };
    const updateTimer = setTimeout(prepareUpdate, 5000);
    const updateInterval = setInterval(prepareUpdate, 4 * 60 * 60 * 1000);
    return () => {
      cancelled = true;
      unlisten?.();
      clearTimeout(updateTimer);
      clearInterval(updateInterval);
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
  useEffect(() => {
    if (!afterPaint) return;
    const preview = !isTauri() && new URLSearchParams(window.location.search).has('demoGit');
    if (!preview && !(isTauri() && isMac)) return;
    void import('./firstLaunchGit').then(({ checkFirstLaunchGit }) => checkFirstLaunchGit(preview));
  }, [afterPaint]);
  return (
    <>
      <div className="h-full">
        <ErrorBoundary>{children}</ErrorBoundary>
      </div>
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
  const customAccent = useSettings((s) => s.customAccent);
  const chrome = useSettings((s) => s.chrome);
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

  // Window stays hidden until the tip shell invokes reveal (or this fallback).
  // bring_main_to_front activates the app so we still come to the front on macOS.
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
        const result = await resolveStartupOpen({
          openRepository,
          loadRecents: () => useRepo.getState().loadRecents(),
          cliPendingOpen: () => ipc.cliPendingOpen(),
          provisionalPath: () => {
            const s = useRepo.getState();
            return s.provisional ? (s.repo?.path ?? null) : null;
          },
          recents: () => useRepo.getState().recents,
          repoTabs: () => useUi.getState().repoTabs,
        });
        if (cancelled) return;
        if (result.kind === 'clone') {
          setPendingClone(result.preset);
          enter('/welcome');
          return;
        }
        if (result.kind === 'welcome') {
          enter('/welcome');
          return;
        }
        // Mount against the in-flight open so panes paint as HEAD lands.
        enter('/repo');
        await result.opened;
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
    let cancelled = false;
    const stillFollowing = () => !cancelled && useSettings.getState().followSystem;

    const paint = (target: typeof theme, prefersDark?: boolean) => {
      // Follow system stores both pair canvases so the next cold start matches the
      // OS now, not the side that happened to be open at quit.
      rememberWindowChrome(target, prefersDark);
      if (useSettings.getState().theme === target) return;
      // Launch, wake, and activate all call this, and setTheme(null) fires the
      // listeners again. A view transition here aborts the one still running.
      // The crossfade stays on the explicit theme change (setTheme / palette).
      useSettings.setState({ theme: target });
    };

    const applySystem = (prefersDark: boolean) => {
      if (cancelled || !useSettings.getState().followSystem) return;
      const latest = useSettings.getState();
      const target = themeForSystem(latest.theme, latest.themePairId, prefersDark);
      paint(target, prefersDark);
    };

    const syncTheme = async () => {
      const state = useSettings.getState();
      if (!state.followSystem) {
        paint(state.theme);
        void syncWindowChrome(state.theme);
        return;
      }
      // A locked theme pins NSApp. Release it, then read effectiveAppearance.
      // If the user locks a side while that read is in flight, pin again after
      // the release resolves so the lock wins.
      const prefersDark = await releaseToSystemTheme(stillFollowing);
      if (!useSettings.getState().followSystem) {
        paint(useSettings.getState().theme);
        void syncWindowChrome(useSettings.getState().theme);
        return;
      }
      if (cancelled || prefersDark === null) return;
      applySystem(prefersDark);
    };

    void syncTheme();
    if (!followSystem) {
      return () => {
        cancelled = true;
      };
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onMedia = () => {
      void syncTheme();
    };
    mediaQuery.addEventListener('change', onMedia);

    // Sleep drops AppleInterfaceThemeChangedNotification. Rust re-emits on wake
    // and activate; hiding the window (macOS close) only shows up as visibility.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncTheme();
    };
    document.addEventListener('visibilitychange', onVisible);

    let unlistenTheme: (() => void) | undefined;
    let unlistenWindow: (() => void) | undefined;
    if (isTauri()) {
      void listen('system-theme', (payload) => {
        // Watcher already read NSApp on the main thread. Re-reading here
        // calls setTheme(null), which fires onThemeChanged with the old pin.
        if (typeof payload === 'boolean') applySystem(payload);
        else void syncTheme();
      }).then((stop) => {
        if (cancelled) stop();
        else unlistenTheme = stop;
      });
      void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
        if (cancelled) return;
        const stop = await getCurrentWindow().onThemeChanged(() => {
          // macOS: `system-theme` already carried NSApp. This event is tao's
          // cache, and setTheme(null) fires it again with the previous pin.
          if (isMac) return;
          void syncTheme();
        });
        if (cancelled) stop();
        else unlistenWindow = stop;
      });
    }

    return () => {
      cancelled = true;
      mediaQuery.removeEventListener('change', onMedia);
      document.removeEventListener('visibilitychange', onVisible);
      unlistenTheme?.();
      unlistenWindow?.();
    };
  }, [followSystem, themePairId]);

  // Flush island geometry when the window hides (macOS close) or the page unloads.
  useEffect(() => {
    const flush = () => {
      const ui = useUi.getState();
      flushBootLayout(ui.terminalOpen);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  // Layout, not effect: setTheme's flushSync runs this inside the view-transition
  // callback, so the new snapshot already has the new class, accent, and window chrome.
  // Follow-system updates set state without a transition; this still paints them
  // before the browser frame.
  useLayoutEffect(() => {
    const root = document.documentElement;
    applyTheme(root, theme);
    applyAccent(root, accent, customAccent);
    void syncWindowChrome(theme);
  }, [theme, accent, customAccent]);

  useEffect(() => {
    applyChrome(document.documentElement, chrome);
  }, [chrome]);

  useEffect(() => {
    void ipc.setCredentialPrefs(sshKeyPath.trim() || null, sshUseAgent, useCredentialHelper);
  }, [sshKeyPath, sshUseAgent, useCredentialHelper]);

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    void listenPostHookWarnings((warning) => {
      void import('@/shared/postHookWarning').then(({ showPostHookWarning }) => {
        if (!cancelled) showPostHookWarning(warning);
      });
    }).then((unlisten) => {
      if (cancelled) unlisten();
      else stop = unlisten;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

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
