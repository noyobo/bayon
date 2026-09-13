import { cn } from '@angkorgit/design-system';
import { themeBase, useSettings } from '@/features/settings/store';
import { fileTypeIconId } from '@/shared/fileTypeIcon';

export function FileTypeIcon({ path, className }: { path: string; className?: string }) {
  const theme = useSettings((s) => s.theme);
  const id = fileTypeIconId(path, themeBase(theme) === 'light');
  return (
    <img
      src={`/material-icons/${id}.svg`}
      alt=""
      aria-hidden
      className={cn('size-3.5 shrink-0', className)}
    />
  );
}
