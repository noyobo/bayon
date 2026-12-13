import { previewKindFor } from '@bayon/core';
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  PaneEmpty,
  PaneHeader,
  Spinner,
} from '@bayon/design-system';
import {
  AlertTriangle,
  ExternalLink,
  FileCode,
  Monitor,
  RefreshCw,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PathTip } from '@/components/FilePathLabel';
import { ipc, isTauri, openExternal } from '@/core/ipc';
import { PaneCloseButton } from '@/features/diff/DiffViewChrome';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { DeletedMark } from './DeletedMark';
import { DEVICE_PRESETS, resolvedDevice } from './devicePresets';
import { FileViewModeToggle } from './FileViewModeToggle';
import { deletedPreviewRev, type PreviewStateReaders, previewReadRev } from './previewRev';

/** Build the preview URL, appending device-emulation params when a preset is active. */
function previewUrl(presetId: string, landscape: boolean): string {
  const preset = DEVICE_PRESETS.find((d) => d.id === presetId);
  if (!preset || preset.id === 'responsive') {
    return 'bayon-html://localhost/';
  }
  const resolved = resolvedDevice(preset, landscape);
  const params = new URLSearchParams();
  params.set('safe_top', resolved.safeArea.top.toFixed(1));
  params.set('safe_right', resolved.safeArea.right.toFixed(1));
  params.set('safe_bottom', resolved.safeArea.bottom.toFixed(1));
  params.set('safe_left', resolved.safeArea.left.toFixed(1));
  if (preset.userAgent) params.set('ua', preset.userAgent);
  return `bayon-html://localhost/?${params.toString()}`;
}

/**
 * Rendered preview of a single local HTML file, served over the `bayon-html`
 * protocol inside an in-app iframe. The document and its relative assets load
 * through the same protocol; a device preset constrains the viewport and passes
 * the matching user agent and safe-area insets via the URL query, which the
 * protocol handler injects before the page runs. The viewport itself is bare:
 * no device shell, notch, or status bar chrome is drawn over the page.
 *
 * This is one kind of the file dock, so closing it returns to the diff of the
 * same file rather than emptying the dock.
 */
export function HtmlPreview({ repoPath, file }: { repoPath: string; file: string }) {
  const closeFilePreview = useUi((state) => state.closeFilePreview);
  const target = useUi((state) => state.fileView?.target ?? null);
  const oid = target?.oid;
  const headOid = useRepo((state) => (state.repo?.path === repoPath ? state.repo.headOid : null));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isTauri());
  const [ready, setReady] = useState(!isTauri());
  const [deletedRev, setDeletedRev] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [deviceId, setDeviceId] = useState('responsive');
  const [landscape, setLandscape] = useState(false);

  const filePath = `${repoPath}/${file}`;
  // A page on disk can change under the preview. Reloading on every repository
  // event would drop the page's own state, so ask whether this file moved.
  const statusVersion = useRepo((state) =>
    state.repo?.path === repoPath ? state.statusVersion : 0,
  );
  const worktreeRead = !previewReadRev(target);
  const stampRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isTauri() || !target || !worktreeRead) return;
    let disposed = false;
    const check = () => {
      void ipc
        .fileStamp(repoPath, file)
        .then((stamp) => {
          if (disposed) return;
          if (stampRef.current !== null && stamp !== stampRef.current) {
            setReload((value) => value + 1);
          }
          stampRef.current = stamp;
        })
        .catch(() => {});
    };
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      disposed = true;
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [repoPath, file, target, worktreeRead, statusVersion]);

  // Record the target file before the iframe loads, so the protocol handler can
  // resolve the document and its relative assets. Clear it on unmount.
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    setReady(false);
    setError(null);
    setLoading(true);
    setDeletedRev(null);
    if (!target) {
      setLoading(false);
      return;
    }
    const readers: PreviewStateReaders = {
      fileState: (rev, staged) => ipc.fileState(repoPath, file, rev, staged),
      firstParent: async (rev) => {
        const info = await ipc.commitInfo(repoPath, rev);
        return info.parents[0] ?? null;
      },
    };
    void deletedPreviewRev(readers, target, headOid)
      .then(async (previous) => {
        if (disposed) return;
        setDeletedRev(previous);
        // The pinned commit is the last version of a deleted page; otherwise the
        // revision on screen, or the working tree when nothing is pinned.
        await ipc.htmlPreviewSetTarget(repoPath, file, previous ?? previewReadRev(target));
        if (!disposed) setReady(true);
      })
      .catch((failure) => {
        if (!disposed) setError((failure as { message?: string }).message ?? String(failure));
      });
    return () => {
      disposed = true;
      void ipc.htmlPreviewClearTarget();
    };
  }, [repoPath, file, target, headOid]);
  const preset = DEVICE_PRESETS.find((d) => d.id === deviceId) ?? DEVICE_PRESETS[0];
  const resolved = useMemo(() => resolvedDevice(preset, landscape), [preset, landscape]);
  const isResponsive = preset.id === 'responsive';
  const src = useMemo(() => previewUrl(deviceId, landscape), [deviceId, landscape]);

  // The rendered page plus its loading veil, shared by the fixed device
  // viewport and the bare responsive one.
  const viewport = (
    <>
      {ready && (
        <iframe
          key={`${src}:${reload}`}
          title={`Preview of ${file}`}
          src={src}
          className="size-full border-0 bg-white"
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setError('The HTML document failed to load.');
          }}
        />
      )}
      {loading && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface"
          role="status"
          aria-live="polite"
        >
          <Spinner className="size-5 text-primary" />
          <p className="text-sm font-medium text-foreground">Rendering {file}…</p>
          <p className="text-xs text-muted">Waiting for the document</p>
        </div>
      )}
    </>
  );

  return (
    <section className="flex h-full min-h-0 flex-col bg-transparent" aria-label="HTML preview">
      <PaneHeader>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <FileCode className="size-3.5 shrink-0 text-muted" aria-hidden />
          <PathTip path={file} side="left" triggerClassName="min-w-0">
            <span className="truncate text-xs font-medium">{file}</span>
          </PathTip>
          {deletedRev ? <DeletedMark /> : null}
          <span className="shrink-0 text-xs text-muted">HTML preview</span>
        </span>
        <FileViewModeToggle path={file} kind="preview" oid={oid} />
        <DevicePicker
          deviceId={deviceId}
          landscape={landscape}
          onSelectDevice={setDeviceId}
          onToggleOrientation={() => setLandscape((v) => !v)}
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
        {/* A page served from a commit has no file on disk to hand over. */}
        {deletedRev ? null : (
          <Hint label="Open in external browser">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Open in external browser"
              onClick={() => {
                void ipc.openPath(filePath).catch(() => toast.error('Could not open the page'));
              }}
            >
              <ExternalLink className="size-3.5" />
            </Button>
          </Hint>
        )}
        <PaneCloseButton onClose={closeFilePreview} label="Close preview" />
      </PaneHeader>

      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
          <AlertTriangle className="size-5 text-danger" aria-hidden />
          <p className="text-sm font-medium text-foreground">Could not open HTML preview</p>
          <div className="flex w-full max-w-lg items-start gap-2 rounded-shape border border-border-subtle bg-surface-raised px-3 py-2">
            <pre className="min-w-0 flex-1 select-text whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
              {error}
            </pre>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Copy error"
              onClick={() => {
                void copyToClipboard(error, 'Copied');
              }}
            >
              <FileCode className="size-3.5" />
            </Button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}>
            Retry
          </Button>
        </div>
      ) : previewKindFor(file) !== 'html' ? (
        <PaneEmpty
          icon={<FileCode />}
          title="Not an HTML file"
          description="Only .html and .htm files can be previewed."
        />
      ) : !isTauri() ? (
        <PaneEmpty
          icon={<FileCode />}
          title="HTML preview requires the desktop app"
          description="Open this repository with Tauri to render HTML files."
        >
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void openExternal(`file://${filePath}`)}
          >
            Open in browser
          </Button>
        </PaneEmpty>
      ) : (
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto bg-surface px-6 py-8">
          {/* A device preset only fixes the viewport size and reports its user
              agent and safe-area insets; the page fills it unadorned. */}
          <div
            className={cn(
              'relative overflow-hidden rounded-shape border border-border-subtle bg-white',
              isResponsive ? 'h-full w-full max-w-6xl' : 'shrink-0',
            )}
            style={isResponsive ? undefined : { width: resolved.width, height: resolved.height }}
          >
            {viewport}
          </div>
        </div>
      )}
    </section>
  );
}

/** Device + orientation picker shown in the preview header. */
function DevicePicker({
  deviceId,
  landscape,
  onSelectDevice,
  onToggleOrientation,
}: {
  deviceId: string;
  landscape: boolean;
  onSelectDevice: (id: string) => void;
  onToggleOrientation: () => void;
}) {
  const current = DEVICE_PRESETS.find((d) => d.id === deviceId) ?? DEVICE_PRESETS[0];
  const isResponsive = current.id === 'responsive';

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Choose device"
            aria-haspopup="menu"
            className="gap-1.5"
          >
            {isResponsive ? <Monitor className="size-3.5" /> : <Smartphone className="size-3.5" />}
            <span className="hidden sm:inline">{current.label}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          {DEVICE_PRESETS.map((preset) => (
            <DropdownMenuItem key={preset.id} onSelect={() => onSelectDevice(preset.id)}>
              {preset.id === 'responsive' ? (
                <Monitor className="size-3.5" />
              ) : (
                <Smartphone className="size-3.5" />
              )}
              <span className={cn(deviceId === preset.id && 'font-medium')}>{preset.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Hint label={landscape ? 'Rotate to portrait' : 'Rotate to landscape'}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={landscape ? 'Rotate to portrait' : 'Rotate to landscape'}
          disabled={isResponsive}
          onClick={onToggleOrientation}
        >
          <RotateCcw className="size-3.5" />
        </Button>
      </Hint>
    </div>
  );
}
