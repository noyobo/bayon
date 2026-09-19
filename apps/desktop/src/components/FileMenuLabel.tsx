import { cn, DropdownMenuSubject } from '@angkorgit/design-system';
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
export function FileMenuLabel({ path }: { path: string }) {
  return (
    <DropdownMenuSubject>
      <FileLabel path={path} />
    </DropdownMenuSubject>
  );
}
