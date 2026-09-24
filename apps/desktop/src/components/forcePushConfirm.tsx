import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spinner,
} from '@bayon/design-system';
import { AlertTriangle, ArrowUpFromLine, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { createPromptStore, usePromptHost } from './createPromptStore';

export interface ForcePushPicture {
  /** Commits on the upstream that this branch does not have. */
  behind: number;
  /** Subjects loaded in the graph. May be shorter than `behind`. */
  dropped: { oid: string; summary: string }[];
}

export interface ForcePushConfirmOptions {
  branch: string;
  remote: string;
  /** Fetch the remote this push targets. Null when fetch did not run. */
  onFetch: () => Promise<ForcePushPicture | null>;
}

const useForcePushStore = createPromptStore<ForcePushConfirmOptions, boolean>(false, {
  restoreFocus: true,
});

/** Confirm an explicit Force push. Fetch refreshes the picture and does not push.
 *  Confirm still goes through force-with-lease in the engine. */
export function forcePushConfirmDialog(options: ForcePushConfirmOptions): Promise<boolean> {
  return useForcePushStore.getState().ask(options);
}

function overwriteCopy(remote: string, branch: string, picture: ForcePushPicture | null): string {
  if (picture && picture.behind > 0) {
    const count = picture.behind;
    return `Force push overwrites ${count} commit${count === 1 ? '' : 's'} on ${remote}/${branch} that this branch does not have.`;
  }
  return `Overwrite ${remote}/${branch} with your local history. If the remote gained commits since your last fetch, this push is refused.`;
}

export function ForcePushHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(useForcePushStore, false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const [picture, setPicture] = useState<ForcePushPicture | null>(null);
  const [pending, setPending] = useState(false);
  const [shownFor, setShownFor] = useState(request);
  if (shownFor !== request) {
    setShownFor(request);
    setPicture(null);
    setPending(false);
  }

  const branch = request?.branch ?? '';
  const remote = request?.remote ?? '';
  const dropped = picture?.dropped ?? [];
  const showList = dropped.length > 0;

  const fetchRemote = async () => {
    if (!request || pending) return;
    setPending(true);
    try {
      const next = await request.onFetch();
      if (next) setPicture(next);
    } catch (error) {
      toast.error(`Fetch failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent
        className={showList ? undefined : 'max-w-dialog-sm'}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          confirmRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-danger" />
            Force push {branch}?
          </DialogTitle>
          <DialogDescription>{overwriteCopy(remote, branch, picture)}</DialogDescription>
        </DialogHeader>
        {showList && (
          <DialogBody>
            <ul className="max-h-48 select-text overflow-y-auto rounded-shape border border-border-subtle bg-surface-raised py-1">
              {dropped.map((commit) => (
                <li
                  key={commit.oid}
                  className="flex items-baseline gap-3 px-2.5 py-1.5 text-xs leading-relaxed"
                >
                  <span className="min-w-0 flex-1 truncate text-foreground">
                    {commit.summary || commit.oid.slice(0, 7)}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-faint">
                    {commit.oid.slice(0, 7)}
                  </span>
                </li>
              ))}
            </ul>
            {picture && picture.behind > dropped.length && (
              <p className="text-xs text-muted">
                {picture.behind - dropped.length} more outside the loaded history.
              </p>
            )}
          </DialogBody>
        )}
        <DialogFooter className="flex-wrap">
          <Button variant="ghost" disabled={pending} onClick={() => settle(false)}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            disabled={pending}
            aria-label={`Fetch ${remote}`}
            onClick={() => void fetchRemote()}
          >
            {pending ? <Spinner /> : <RefreshCw className="size-3.5" />}
            Fetch
          </Button>
          <Button variant="danger" ref={confirmRef} disabled={pending} onClick={() => settle(true)}>
            <ArrowUpFromLine className="size-3.5" />
            Force push
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
