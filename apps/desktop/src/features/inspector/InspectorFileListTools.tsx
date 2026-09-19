import { Hint, ToggleButton } from '@angkorgit/design-system';
import { FolderTree, Search } from 'lucide-react';
import { useUi } from '@/features/ui/store';

/** Filter + tree toggles shared by Inspector PaneHeader and Desktop Changes tabs. */
export function InspectorFileListTools() {
  const fileFilterOpen = useUi((s) => s.fileFilterOpen);
  const setFileFilterOpen = useUi((s) => s.setFileFilterOpen);
  const fileTree = useUi((s) => s.fileTree);
  const setFileTree = useUi((s) => s.setFileTree);

  return (
    <div className="flex items-center gap-0.5">
      <Hint label={fileFilterOpen ? 'Hide file filter' : 'Filter files'}>
        <ToggleButton
          pressed={fileFilterOpen}
          aria-label={fileFilterOpen ? 'Hide file filter' : 'Filter files'}
          onClick={() => setFileFilterOpen(!fileFilterOpen)}
        >
          <Search className="size-3.5" />
        </ToggleButton>
      </Hint>
      <span className="mx-1 h-4 w-px bg-border-subtle" />
      <Hint label={fileTree ? 'Show flat file list' : 'Show folder tree'}>
        <ToggleButton
          pressed={fileTree}
          aria-label={fileTree ? 'Show flat file list' : 'Show folder tree'}
          onClick={() => setFileTree(!fileTree)}
        >
          <FolderTree className="size-3.5" />
        </ToggleButton>
      </Hint>
    </div>
  );
}
