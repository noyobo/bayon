import {
  Button,
  Hint,
  Kbd,
  PaneEmpty,
  PaneHeader,
  Spinner,
  TabStrip,
} from '@angkorgit/design-system';
import { LogicalPosition, LogicalSize } from '@tauri-apps/api/dpi';
import type { Webview } from '@tauri-apps/api/webview';
import { AlertTriangle, Copy, ExternalLink, Globe2, RefreshCw, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ipc, isTauri, listen, openExternal } from '@/core/ipc';
import { useSettings } from '@/features/settings/store';
import { type BrowserViewTarget, useUi } from '@/features/ui/store';

const WEBVIEW_LABEL = 'browser-view';

function message(error: unknown): string {
  return (
    (error as { payload?: string; message?: string }).payload ??
    (error as { message?: string }).message ??
    String(error)
  );
}

export function BrowserView({ target }: { target: BrowserViewTarget }) {
  const closeBrowserView = useUi((state) => state.closeBrowserView);
  const activeTab = target.tabs.find((tab) => tab.url === target.activeUrl);
  const activeUrl = activeTab?.url ?? target.activeUrl;
  const activeLabel = activeTab?.label ?? 'Browser';
  const overlayOpen = useUi(
    (state) =>
      state.paletteOpen ||
      state.recentReposOpen ||
      state.branchSwitcherOpen ||
      state.panelsOpen ||
      state.dialog !== null,
  );
  const zoom = useSettings((state) => state.zoom);
  const hostRef = useRef<HTMLDivElement>(null);
  const webviewRef = useRef<Webview | null>(null);
  const overlayOpenRef = useRef(overlayOpen);
  const loadingRef = useRef(isTauri());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isTauri());
  const [reload, setReload] = useState(0);
  overlayOpenRef.current = overlayOpen;

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen('browser-view-escape', closeBrowserView).then((stop) => {
      unlisten = stop;
    });
    return () => unlisten?.();
  }, [closeBrowserView]);

  useLayoutEffect(() => {
    if (!isTauri()) return;
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let stopLoadStarted: (() => void) | undefined;
    let stopLoadFinished: (() => void) | undefined;
    const observer = new ResizeObserver(() => {
      const webview = webviewRef.current;
      if (!webview) return;
      const bounds = host.getBoundingClientRect();
      void Promise.all([
        webview.setPosition(new LogicalPosition(bounds.left * zoom, bounds.top * zoom)),
        webview.setSize(
          new LogicalSize(Math.max(1, bounds.width * zoom), Math.max(1, bounds.height * zoom)),
        ),
      ]).catch(() => undefined);
    });
    observer.observe(host);
    setError(null);
    setLoading(true);
    loadingRef.current = true;

    void Promise.all([
      listen('browser-view-load-started', () => {
        if (disposed) return;
        loadingRef.current = true;
        setLoading(true);
      }),
      listen('browser-view-load-finished', () => {
        if (disposed) return;
        loadingRef.current = false;
        setLoading(false);
        if (!overlayOpenRef.current) void webviewRef.current?.show().catch(() => undefined);
      }),
      import('@tauri-apps/api/webview'),
    ])
      .then(async ([unlistenStarted, unlistenFinished, { Webview }]) => {
        stopLoadStarted = unlistenStarted;
        stopLoadFinished = unlistenFinished;
        if (disposed) {
          unlistenStarted();
          unlistenFinished();
          return;
        }
        const bounds = host.getBoundingClientRect();
        await ipc.browserViewOpen(activeUrl, {
          x: bounds.left * zoom,
          y: bounds.top * zoom,
          width: Math.max(1, bounds.width * zoom),
          height: Math.max(1, bounds.height * zoom),
        });
        const webview = await Webview.getByLabel(WEBVIEW_LABEL);
        if (!webview) throw new Error('Browser view was not created');
        if (disposed) {
          await webview.close();
          return;
        }
        webviewRef.current = webview;
        if (overlayOpenRef.current || loadingRef.current) await webview.hide();
        else await webview.show();
      })
      .catch((reason) => {
        if (!disposed) {
          setLoading(false);
          setError(message(reason));
        }
      });

    return () => {
      disposed = true;
      observer.disconnect();
      stopLoadStarted?.();
      stopLoadFinished?.();
      const webview = webviewRef.current;
      webviewRef.current = null;
      void webview?.close();
    };
  }, [activeUrl, zoom, reload]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview) return;
    void (overlayOpen || loadingRef.current ? webview.hide() : webview.show()).catch(
      () => undefined,
    );
  }, [overlayOpen]);

  function closeTab(url: string) {
    const index = target.tabs.findIndex((tab) => tab.url === url);
    const tabs = target.tabs.filter((tab) => tab.url !== url);
    if (tabs.length === 0) {
      closeBrowserView();
      return;
    }
    const activeUrl =
      target.activeUrl === url
        ? tabs[Math.min(Math.max(index, 0), tabs.length - 1)].url
        : target.activeUrl;
    useUi.getState().openBrowserView({ tabs, activeUrl });
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-transparent" aria-label="Browser view">
      <PaneHeader>
        <TabStrip
          items={target.tabs.map((tab) => ({
            id: tab.url,
            label: tab.label,
            title: tab.url,
            icon: <Globe2 className="size-2.5" />,
          }))}
          activeId={activeUrl}
          onSelect={(url) => useUi.getState().openBrowserView({ ...target, activeUrl: url })}
          onClose={closeTab}
          size="sm"
          className="h-6 flex-1"
        />
        <Hint label="Reload page">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reload page"
            onClick={() => setReload((value) => value + 1)}
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </Hint>
        <Hint label="Open in external browser">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Open in external browser"
            onClick={() => {
              void openExternal(activeUrl).catch(() => toast.error('Could not open the page'));
            }}
          >
            <ExternalLink className="size-3.5" />
          </Button>
        </Hint>
        <Hint
          label={
            <span className="flex items-center gap-1">
              Close Browser view <Kbd>Esc</Kbd>
            </span>
          }
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close Browser view"
            onClick={closeBrowserView}
          >
            <X className="size-4" />
          </Button>
        </Hint>
      </PaneHeader>

      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
          <AlertTriangle className="size-5 text-danger" aria-hidden />
          <p className="text-sm font-medium text-foreground">Could not open Browser view</p>
          <div className="flex w-full max-w-lg items-start gap-2 rounded-md border border-border-subtle bg-surface-raised px-3 py-2">
            <pre className="min-w-0 flex-1 select-text whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
              {error}
            </pre>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copy error"
              onClick={() => {
                void navigator.clipboard.writeText(error);
                toast.success('Copied');
              }}
            >
              <Copy className="size-3.5" />
            </Button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}>
            Retry
          </Button>
        </div>
      ) : !isTauri() ? (
        <PaneEmpty
          icon={<Globe2 />}
          title="Browser view requires the desktop app"
          description="Open this repository with Tauri to embed remote pages."
        >
          <Button variant="secondary" size="sm" onClick={() => void openExternal(activeUrl)}>
            Open in browser
          </Button>
        </PaneEmpty>
      ) : (
        <div
          ref={hostRef}
          className="relative min-h-0 flex-1"
          aria-label="Embedded browser content"
        >
          {loading && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface"
              role="status"
              aria-live="polite"
            >
              <Spinner className="size-5 text-primary" />
              <p className="text-sm font-medium text-foreground">Loading {activeLabel}…</p>
              <p className="text-xs text-muted">Waiting for the remote page</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
