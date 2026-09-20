import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSubject } from '@bayon/design-system';
import { Copy, GitCommitHorizontal } from 'lucide-react';
import { Fragment } from 'react';
import { copyToClipboard } from '@/shared/opFeedback';

/** Commit header: mark, short oid, faded summary. */
export function CommitMenuLabel({ shortOid, summary }: { shortOid: string; summary?: string }) {
  return (
    <DropdownMenuSubject>
      <GitCommitHorizontal className="size-3.5 shrink-0" />
      <span className="shrink-0 font-mono">{shortOid}</span>
      {summary ? <span className="min-w-0 truncate font-normal">{summary}</span> : null}
    </DropdownMenuSubject>
  );
}

export function CopyCommitHashItem({ oid, disabled }: { oid: string; disabled?: boolean }) {
  return (
    <Fragment>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={disabled}
        onClick={() => {
          void copyToClipboard(oid, 'Hash copied');
        }}
      >
        <Copy /> Copy hash
      </DropdownMenuItem>
    </Fragment>
  );
}
