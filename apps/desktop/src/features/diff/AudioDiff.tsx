import { type FileDiff, formatBytes } from '@bayon/core';
import { PaneEmpty } from '@bayon/design-system';
import { AudioLines } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ipc, type MediaBytes } from '@/core/ipc';
import type { DiffViewContext } from '@/features/file-view/fileViewContext';

const MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  wave: 'audio/wav',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
};

function audioMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return MIME[ext] ?? 'audio/mpeg';
}

function dataUrl(path: string, contents: string): string {
  return `data:${audioMime(path)};base64,${contents}`;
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
          <audio controls src={src} className="w-full" />
        ) : (
          <span className="text-xs text-muted">No audio</span>
        )}
      </div>
    </figure>
  );
}

export function AudioDiff({ diff, context }: { diff: FileDiff; context?: DiffViewContext }) {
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
        icon={<AudioLines />}
        title="Audio preview unavailable"
        description="Playback is only available for working-copy changes."
      />
    );
  }

  if (error) {
    return (
      <PaneEmpty
        icon={<AudioLines />}
        title="Audio unavailable"
        description="The audio could not be loaded."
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
