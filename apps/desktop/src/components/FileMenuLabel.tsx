import { cn, DropdownMenuSubject } from '@bayon/design-system';
import { Folder } from 'lucide-react';
import { FilePathLabel } from './FilePathLabel';
import { FileTypeIcon } from './FileTypeIcon';

/** Type icon + path — the usual pair in lists, menus, and pane headers. */
export function FileLabel({
  path,
  showDir,
  className,
}: {
  path: string;
  showDir?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('flex min-w-0 flex-1 items-center gap-1.5', className)}>
      <FileTypeIcon path={path} />
      <FilePathLabel path={path} showDir={showDir} className="min-w-0 flex-1 text-xs" />
    </span>
  );
}

/** File path header for context menus: FileLabel inside the menu subject chrome. */
export function FileMenuLabel({ path, folder = false }: { path: string; folder?: boolean }) {
  return (
    <DropdownMenuSubject>
      {folder ? (
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <Folder className="size-3.5 shrink-0" />
          <FilePathLabel path={path} className="min-w-0 flex-1 text-xs" />
        </span>
      ) : (
        <FileLabel path={path} />
      )}
    </DropdownMenuSubject>
  );
}
