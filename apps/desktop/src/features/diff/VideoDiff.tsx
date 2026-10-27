import { type FileDiff, formatBytes } from '@bayon/core';
import { cn, PaneEmpty } from '@bayon/design-system';
import { Pause, Play, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ipc, type MediaBytes } from '@/core/ipc';
import { SpectrumCanvas, useMediaSpectrum } from '@/features/diff/mediaSpectrum';
import type { DiffViewContext } from '@/features/file-view/fileViewContext';

const MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
};

function videoMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return MIME[ext] ?? 'video/mp4';
}

function dataUrl(path: string, contents: string): string {
  return `data:${videoMime(path)};base64,${contents}`;
}

/** Human `seconds` as `m:ss`; empty before duration is known. */
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * A single side of a video diff: the frame plus a custom control bar
 * (play/pause, seekable progress, time) instead of native `<video>` chrome.
 */
function VideoPlayer({ src, name }: { src: string; name: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const analyser = useMediaSpectrum(ref);

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);

  const toggle = () => {
    const node = ref.current;
    if (!node) return;
    if (node.paused) void node.play();
    else node.pause();
  };

  const seek = (ratio: number) => {
    const node = ref.current;
    if (!node || !Number.isFinite(node.duration) || node.duration <= 0) return;
    node.currentTime = Math.min(Math.max(ratio, 0), 1) * node.duration;
    setCurrent(node.currentTime);
  };

  const ratio = duration > 0 ? current / duration : 0;

  return (
    <figure className="flex h-full min-h-0 flex-col">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause' : 'Play'}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-surface"
      >
        <video
          ref={ref}
          src={src}
          preload="metadata"
          playsInline
          className="max-h-full max-w-full"
          onClick={(event) => event.stopPropagation()}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        />
        {!playing && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-14 items-center justify-center rounded-pill bg-button-primary text-button-primary-fg shadow-raised">
              <Play className="size-6" aria-hidden />
            </span>
          </span>
        )}
      </button>

      <figcaption className="flex shrink-0 flex-col gap-1 border-t border-border-subtle px-3 py-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? 'Pause' : 'Play'}
            className="flex size-6 items-center justify-center rounded-shape-sm text-muted transition-colors hover:bg-control-hover"
          >
            {playing ? (
              <Pause className="size-4" aria-hidden />
            ) : (
              <Play className="size-4" aria-hidden />
            )}
          </button>
          <button
            type="button"
            role="slider"
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(ratio * 100)}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              seek((event.clientX - rect.left) / rect.width);
            }}
            className="group relative h-4 flex-1 cursor-pointer"
          >
            <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-pill bg-control-hover" />
            <span
              className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-pill bg-button-primary"
              style={{ width: `${ratio * 100}%` }}
            />
          </button>
          <span className="shrink-0 text-xs tabular-nums text-muted">
            {formatTime(current)} / {formatTime(duration)}
          </span>
        </div>
        <SpectrumCanvas analyser={analyser} className="h-12 w-full" />
        <span className="truncate text-xs text-muted">{name}</span>
      </figcaption>
    </figure>
  );
}

function SideCard({
  label,
  frame,
  src,
  name,
  bytes,
}: {
  label: 'Deleted' | 'Added';
  frame: 'danger' | 'success';
  src: string | null;
  name: string;
  bytes: number | null;
}) {
  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-island bg-island shadow-island">
      <header className="flex shrink-0 items-center justify-between border-b border-border-subtle px-3 py-1.5">
        <span
          className={cn(
            'text-xs font-semibold',
            frame === 'danger' ? 'text-danger' : 'text-success',
          )}
        >
          {label}
        </span>
        {bytes != null && (
          <span className="text-xs tabular-nums text-muted">{formatBytes(bytes)}</span>
        )}
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        {src ? (
          <VideoPlayer src={src} name={name} />
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <span aria-hidden className="rounded-shape-lg bg-plate p-3 text-muted [&_svg]:size-6">
              <Video />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">No video</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                This side has no video file.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function VideoDiff({ diff, context }: { diff: FileDiff; context?: DiffViewContext }) {
  const [media, setMedia] = useState<MediaBytes>({ old: null, new: null });
  const [error, setError] = useState(false);

  const repoPath = context?.repoPath;
  const staged = context?.target?.staged ?? false;
  const isWorkingCopy = context?.purpose === 'working';

  useEffect(() => {
    if (!repoPath || !isWorkingCopy) return;
    let cancelled = false;
    setError(false);
    setMedia({ old: null, new: null });
    void ipc
      .diffMediaBytes(repoPath, diff.path, staged)
      .then((result) => {
        if (!cancelled) setMedia(result);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [repoPath, staged, diff.path, isWorkingCopy]);

  if (!repoPath || !isWorkingCopy) {
    return (
      <PaneEmpty
        icon={<Video />}
        title="Video preview unavailable"
        description="Playback is only available for working-copy changes."
      />
    );
  }

  if (error) {
    return (
      <PaneEmpty
        icon={<Video />}
        title="Video unavailable"
        description="The video could not be loaded."
      />
    );
  }

  const previousSrc = media.old ? dataUrl(diff.oldPath ?? diff.path, media.old) : null;
  const currentSrc = media.new ? dataUrl(diff.path, media.new) : null;

  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-4 p-4">
      <SideCard
        label="Deleted"
        frame="danger"
        src={previousSrc}
        name={diff.oldPath ?? diff.path}
        bytes={diff.oldBytes}
      />
      <SideCard
        label="Added"
        frame="success"
        src={currentSrc}
        name={diff.path}
        bytes={diff.newBytes}
      />
    </div>
  );
}
