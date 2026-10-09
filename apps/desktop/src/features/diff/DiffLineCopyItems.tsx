import { DropdownMenuItem } from '@bayon/design-system';
import { Copy, TextSelect } from 'lucide-react';
import { Fragment } from 'react';
import { copyToClipboard } from '@/shared/opFeedback';

/** Reading actions shared by Diff and History; staging remains in working Diff. */
export function DiffLineCopyItems({
  selection,
  content,
  onSelectAll,
}: {
  selection: string;
  content: string;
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
      <DropdownMenuItem onClick={onSelectAll}>
        <TextSelect /> Select all
      </DropdownMenuItem>
    </Fragment>
  );
}
