import { cn, themeBase } from '@angkorgit/design-system';
import { useEffect, useSyncExternalStore } from 'react';
import { useSettings } from '@/features/settings/store';
import {
  fileTypeIconId,
  getFileTypeManifest,
  loadFileTypeManifest,
  subscribeFileTypeManifest,
} from '@/shared/fileTypeIcon';

export function FileTypeIcon({ path, className }: { path: string; className?: string }) {
  const theme = useSettings((s) => s.theme);
  const manifest = useSyncExternalStore(
    subscribeFileTypeManifest,
    getFileTypeManifest,
    getFileTypeManifest,
  );
  useEffect(() => {
    void loadFileTypeManifest();
  }, []);
  const id = fileTypeIconId(path, themeBase(theme) === 'light', manifest);
  return (
    <img
      src={`/material-icons/${id}.svg`}
      alt=""
      aria-hidden
      className={cn('size-3.5 shrink-0', className)}
    />
  );
}
