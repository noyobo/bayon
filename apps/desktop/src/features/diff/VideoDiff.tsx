import { type FileDiff, formatBytes } from '@bayon/core';
import { PaneEmpty } from '@bayon/design-system';
import { Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ipc, type MediaBytes } from '@/core/ipc';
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

function SidePlayer({
  label,
  frame,
  src,
  bytes,
}: {
  label: 'Deleted' | 'Added';
  frame: 'danger' | 'success';
  src: string | null;
  bytes: number | null;
}) {
  return (
    <figure className="flex h-full min-h-0 flex-col items-center gap-2">
      <figcaption
        className={`shrink-0 text-xs font-semibold ${
          frame === 'danger' ? 'text-danger' : 'text-success'
        }`}
      >
        {label}
        {bytes != null && (
          <span className="ml-2 font-normal tabular-nums text-muted">{formatBytes(bytes)}</span>
        )}
      </figcaption>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        {src ? (
          <video controls src={src} className="max-h-full max-w-full" />
        ) : (
          <span className="text-xs text-muted">No video</span>
        )}
      </div>
    </figure>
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
      <SidePlayer label="Deleted" frame="danger" src={previousSrc} bytes={diff.oldBytes} />
      <SidePlayer label="Added" frame="success" src={currentSrc} bytes={diff.newBytes} />
    </div>
  );
}
