import { DropdownMenuSubject } from '@angkorgit/design-system';
import { FilePathLabel } from './FilePathLabel';
import { FileTypeIcon } from './FileTypeIcon';

/** File path header for context menus: type icon + FilePathLabel. */
export function FileMenuLabel({ path }: { path: string }) {
  return (
    <DropdownMenuSubject>
      <FileTypeIcon path={path} />
      <FilePathLabel path={path} className="flex-1 text-xs" />
    </DropdownMenuSubject>
  );
}
