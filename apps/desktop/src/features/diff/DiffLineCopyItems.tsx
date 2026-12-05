import { DropdownMenuItem } from '@bayon/design-system';
import { Copy, MapPin, TextSelect } from 'lucide-react';
import { Fragment } from 'react';
import { toast } from 'sonner';
import { copyToClipboard } from '@/shared/opFeedback';

/** Reading actions shared by Diff and History; staging remains in working Diff. */
export function DiffLineCopyItems({
  selection,
  content,
  location,
  onSelectAll,
}: {
  selection: string;
  content: string;
  location: string | null;
  onSelectAll: () => void;
}) {
  return (
    <Fragment>
      {selection && (
        <DropdownMenuItem onClick={() => void copyToClipboard(selection, 'Copied')}>
          <Copy /> Copy
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => void copyToClipboard(content, 'Line copied')}>
        <Copy /> Copy line
      </DropdownMenuItem>
      {location && (
        <DropdownMenuItem
          onClick={() => {
            void copyToClipboard(location, 'Location copied').catch(() => {
              toast.error('Could not copy the file location');
            });
          }}
        >
          <MapPin /> Copy location
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={onSelectAll}>
        <TextSelect /> Select all
      </DropdownMenuItem>
    </Fragment>
  );
}
