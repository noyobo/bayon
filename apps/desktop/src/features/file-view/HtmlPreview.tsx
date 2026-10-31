import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  Kbd,
  PaneEmpty,
  PaneHeader,
  Spinner,
} from '@bayon/design-system';
import {
  AlertTriangle,
  Code2,
  ExternalLink,
  Monitor,
  RefreshCw,
  RotateCw,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ipc, isTauri, openExternal } from '@/core/ipc';
import { type HtmlPreviewTarget, useUi } from '@/features/ui/store';
import { copyToClipboard } from '@/shared/opFeedback';
import { DEVICE_PRESETS, resolvedDevice } from './devicePresets';

function isHtmlFile(path: string): boolean {
  return /\.html?$/i.test(path);
}

/** Device notch / home-indicator chrome, drawn over the preview viewport. */
function NotchOverlay({ deviceId, landscape }: { deviceId: string; landscape: boolean }) {
  const preset = DEVICE_PRESETS.find((d) => d.id === deviceId);
  if (!preset || !preset.notch) return null;
  const resolved = resolvedDevice(preset, landscape);
  const notch = resolved.notch;
  if (!notch || notch.style === 'none') return null;

  const viewW = resolved.width;
  const viewH = resolved.height;
  const cx = viewW / 2 + notch.x;

  return (
    <svg
      className="pointer-events-none absolute inset-0 size-full"
      viewBox={`0 0 ${viewW} ${viewH}`}
      aria-hidden
    >
      {notch.style === 'dynamic-island' ? (
        <rect
          x={cx - notch.width / 2}
          y={notch.y}
          width={notch.width}
          height={notch.height}
          rx={notch.radius}
          fill="#000"
        />
      ) : (
        <path
          d={[
            `M ${cx - notch.width / 2} ${notch.y + notch.height}`,
            `V ${notch.y + notch.radius}`,
            `Q ${cx - notch.width / 2} ${notch.y} ${cx - notch.width / 2 + notch.radius} ${notch.y}`,
            `H ${cx + notch.width / 2 - notch.radius}`,
            `Q ${cx + notch.width / 2} ${notch.y} ${cx + notch.width / 2} ${notch.y + notch.radius}`,
            `V ${notch.y + notch.height}`,
            'Z',
          ].join(' ')}
          fill="#000"
        />
      )}
    </svg>
  );
}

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
 * protocol handler injects before the page runs. The notch chrome is DOM, so it
 * stacks correctly above the iframe and no popup is ever occluded.
 */
export function HtmlPreview({ target }: { target: HtmlPreviewTarget }) {
  const closeHtmlPreview = useUi((state) => state.closeHtmlPreview);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isTauri());
  const [ready, setReady] = useState(!isTauri());
  const [reload, setReload] = useState(0);
  const [deviceId, setDeviceId] = useState('responsive');
  const [landscape, setLandscape] = useState(false);

  const filePath = `${target.repoPath}/${target.file}`;

  // Record the target file before the iframe loads, so the protocol handler can
  // resolve the document and its relative assets. Clear it on unmount.
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    setReady(false);
    setError(null);
    setLoading(true);
    void ipc
      .htmlPreviewSetTarget(target.repoPath, target.file)
      .then(() => {
        if (!disposed) setReady(true);
      })
      .catch((reason) => {
        if (!disposed) {
          setError((reason as { message?: string }).message ?? String(reason));
        }
      });
    return () => {
      disposed = true;
      void ipc.htmlPreviewClearTarget();
    };
  }, [target.repoPath, target.file]);
  const preset = DEVICE_PRESETS.find((d) => d.id === deviceId) ?? DEVICE_PRESETS[0];
  const resolved = useMemo(() => resolvedDevice(preset, landscape), [preset, landscape]);
  const isResponsive = preset.id === 'responsive';
  const src = useMemo(() => previewUrl(deviceId, landscape), [deviceId, landscape]);

  return (
    <section className="flex h-full min-h-0 flex-col bg-transparent" aria-label="HTML preview">
      <PaneHeader>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Code2 className="size-3.5 shrink-0 text-muted" aria-hidden />
          <span className="truncate text-xs font-medium" title={target.file}>
            {target.file}
          </span>
          <span className="shrink-0 text-xs text-muted">HTML preview</span>
        </span>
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
        <Hint label="Open in external browser">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Open in external browser"
            onClick={() => {
              void openExternal(`file://${filePath}`).catch(() =>
                toast.error('Could not open the page'),
              );
            }}
          >
            <ExternalLink className="size-3.5" />
          </Button>
        </Hint>
        <Hint
          label={
            <span className="flex items-center gap-1">
              Close preview <Kbd>Esc</Kbd>
            </span>
          }
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close preview"
            onClick={closeHtmlPreview}
          >
            <X className="size-4" />
          </Button>
        </Hint>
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
              <Code2 className="size-3.5" />
            </Button>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}>
            Retry
          </Button>
        </div>
      ) : !isHtmlFile(target.file) ? (
        <PaneEmpty
          icon={<Code2 />}
          title="Not an HTML file"
          description="Only .html and .htm files can be previewed."
        />
      ) : !isTauri() ? (
        <PaneEmpty
          icon={<Code2 />}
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
          <div
            className={cn(
              'relative flex shrink-0 flex-col overflow-hidden rounded-shape border border-border-subtle bg-black shadow-[0_12px_40px_-12px_rgba(0,0,0,0.5)]',
              isResponsive ? 'h-full w-full max-w-6xl' : '',
            )}
            style={
              isResponsive
                ? undefined
                : {
                    width: resolved.width,
                    height: resolved.height,
                    maxWidth: '100%',
                    maxHeight: '100%',
                  }
            }
          >
            {ready && (
              <iframe
                key={`${src}:${reload}`}
                title={`Preview of ${target.file}`}
                src={src}
                className="size-full flex-1 border-0 bg-white"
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
                <p className="text-sm font-medium text-foreground">Rendering {target.file}…</p>
                <p className="text-xs text-muted">Waiting for the document</p>
              </div>
            )}
            <NotchOverlay deviceId={deviceId} landscape={landscape} />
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
            size="icon-sm"
            aria-label="Choose device"
            aria-haspopup="menu"
            className="gap-1.5 px-2 text-xs"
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
          <RotateCw className="size-3.5" />
        </Button>
      </Hint>
    </div>
  );
}
