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
import { AlertTriangle, ArrowUpFromLine } from 'lucide-react';
import { Fragment, useRef, useState } from 'react';
import { notifyPushFailure } from '@/shared/pushFailure';
import { createPromptStore, usePromptHost } from './createPromptStore';

export interface PushRejectedOptions {
  branch: string;
  remote: string;
  /** True when the divergence looks like our own amended/rebased pushed commits. */
  likelyRewrite: boolean;
  /** Runs the force push; the dialog shows its spinner and closes on success. */
  onForce: () => Promise<void>;
  /** Runs the rebase pull; may resolve conflicts the user then handles. */
  onRebase: () => Promise<void>;
}

const usePushRejectedStore = createPromptStore<PushRejectedOptions, void>(undefined, {
  restoreFocus: true,
});

/** Ask how to recover from a non-fast-forward push. Force push leads when the
 *  divergence is our own rewrite (amend/rebase); Pull (rebase) leads otherwise.
 *  The chosen action runs inside the dialog so its button shows a loading
 *  spinner; the completion sound rides the toast the handler fires. */
export function pushRejectedDialog(options: PushRejectedOptions): Promise<void> {
  return usePushRejectedStore.getState().ask(options);
}

export function PushRejectedHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(usePushRejectedStore, undefined);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<'force' | 'rebase' | null>(null);
  const rewrite = request?.likelyRewrite ?? true;
  const branch = request?.branch ?? '';
  const busy = pending !== null;

  const run = async (kind: 'force' | 'rebase', handler: () => Promise<void>) => {
    setPending(kind);
    try {
      await handler();
      setPending(null);
      settle();
    } catch (error) {
      const failure = notifyPushFailure(error, request?.remote ?? '', branch);
      setPending(null);
      if (failure.kind === 'protected_branch' || failure.kind === 'repository_rules') settle();
    }
  };

  const forceButton = (
    <Button
      variant="danger"
      ref={rewrite ? primaryRef : undefined}
      disabled={busy}
      onClick={() => request && void run('force', request.onForce)}
    >
      {pending === 'force' ? <Spinner /> : <ArrowUpFromLine className="size-3.5" />}
      Force push
    </Button>
  );
  // Yellow warning tint: rebase replays your commits and may hit conflicts.
  const rebaseButton = (
    <Button
      variant="secondary"
      ref={rewrite ? undefined : primaryRef}
      className="border-warning-50 text-warning hover:bg-warning-10 hover:text-warning"
      disabled={busy}
      onClick={() => request && void run('rebase', request.onRebase)}
    >
      {pending === 'rebase' ? <Spinner /> : <AlertTriangle className="size-3.5" />}
      Pull (rebase)
    </Button>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Do not let ESC / outside-click dismiss the dialog mid-operation.
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-w-dialog-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          primaryRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-danger" />
            Push rejected — {branch} has diverged
          </DialogTitle>
          <DialogDescription>
            {rewrite
              ? `It looks like you amended or rebased commits on ${branch} that were already pushed. Force push updates the remote with your rewritten history — it uses force-with-lease, so it is refused if the remote moved unexpectedly.`
              : `The remote has commits on ${branch} that you don't have. Pull (rebase) replays your work on top of them; you may need to resolve conflicts. Force push would overwrite the remote work.`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-xs text-muted">
            {rewrite
              ? 'If a teammate pushed to this branch, use Pull (rebase) instead of Force push.'
              : 'Only Force push if you intend to overwrite what is on the remote.'}
          </p>
        </DialogBody>
        <DialogFooter className="flex-wrap">
          <Button variant="ghost" disabled={busy} onClick={() => settle()}>
            Cancel
          </Button>
          {rewrite ? (
            <Fragment>
              {rebaseButton}
              {forceButton}
            </Fragment>
          ) : (
            <Fragment>
              {forceButton}
              {rebaseButton}
            </Fragment>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
