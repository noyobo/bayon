import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@bayon/design-system';
import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BranchPickList } from './BranchPickList';
import { createPromptStore, usePromptHost } from './createPromptStore';

type MergedRemotesRequest = { remote: string; defaultBranch: string; names: string[] };

const useMergedRemotesStore = createPromptStore<MergedRemotesRequest, string[] | null>(null);

export function pickMergedRemotes(request: MergedRemotesRequest): Promise<string[] | null> {
  return useMergedRemotesStore.getState().ask(request);
}

export function MergedRemotesHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(useMergedRemotesStore, null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!request) return;
    setPicked(new Set(request.names));
  }, [request]);

  const count = picked.size;
  const where = request ? `${request.remote}/${request.defaultBranch}` : '';
  const description = request
    ? `Already in ${where}. Uncheck any you want to keep. Squash merges are not listed.`
    : 'Squash merges are not listed.';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-dialog-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          confirmRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-danger" />
            Delete merged remote branches?
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {request && (
          <DialogBody>
            <BranchPickList
              items={request.names.map((name) => ({ name: `${request.remote}/${name}` }))}
              picked={new Set([...picked].map((name) => `${request.remote}/${name}`))}
              onToggle={(full, checked) => {
                const name = full.slice(request.remote.length + 1);
                setPicked((prev) => {
                  const next = new Set(prev);
                  if (checked) next.add(name);
                  else next.delete(name);
                  return next;
                });
              }}
            />
          </DialogBody>
        )}
        <DialogFooter className="flex-wrap">
          <Button variant="ghost" onClick={() => settle(null)}>
            Cancel
          </Button>
          <Button
            ref={confirmRef}
            variant="danger"
            className="min-w-0 max-w-full"
            disabled={count === 0}
            onClick={() => settle([...picked])}
          >
            <span className="min-w-0 truncate">
              Delete {count} from {request?.remote}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
