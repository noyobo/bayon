import {
  amendHasWork,
  commitButtonHint,
  joinCommitMessage,
  splitCommitMessage,
} from '@angkorgit/core';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EditableShell,
  Hint,
  Spinner,
  Textarea,
} from '@angkorgit/design-system';
import { MessageCircleCheck, MessageCircleReply } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { useUndo } from '@/features/history/store';
import { useRepo } from '@/features/repository/store';
import { ensureRepoProfile } from '@/features/settings/profiles';
import { useUi } from '@/features/ui/store';
import { useCommitDraft } from './store';

export function CommitBoxDialog() {
  const dialog = useUi((s) => s.dialog);
  const closeDialog = useUi((s) => s.closeDialog);
  const open = dialog === 'commitBox';
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const reloadGraph = useGraph((s) => s.reload);
  const headCommit = useGraph((s) => s.commits.find((c) => c.isHead) ?? s.commits[0] ?? null);
  const path = repo?.path ?? '';
  const sequencerInProgress = repo?.state === 'cherrypick' || repo?.state === 'revert';
  const message = useCommitDraft((s) => (path ? (s.drafts[path] ?? '') : ''));
  const amend = useCommitDraft((s) => !!path && s.amendFor === path);
  const setMessage = (text: string) => {
    if (path) useCommitDraft.getState().setDraft(path, text);
  };
  const setAmend = (value: boolean) => {
    if (path) useCommitDraft.getState().setAmend(path, value);
  };
  const { summary, body } = splitCommitMessage(message);
  const setSummary = (text: string) => setMessage(joinCommitMessage(text, body));
  const setBody = (text: string) => setMessage(joinCommitMessage(summary, text));
  const summaryRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);

  const stagedCount = status?.files.filter((f) => f.staged).length ?? 0;
  const headMessage = headCommit ? joinCommitMessage(headCommit.summary, headCommit.body) : null;
  const amendReady = amendHasWork(message, headMessage, stagedCount);
  const isMerge = repo?.state === 'merge';

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => summaryRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const commit = async () => {
    if (!path || sequencerInProgress) return;
    if (!summary.trim() && !amend) return;
    if (amend && !amendReady) return;
    if (!amend && stagedCount === 0 && !isMerge) return;
    if (committingRef.current) return;
    committingRef.current = true;
    setCommitting(true);
    try {
      await ensureRepoProfile(path);
      if (amend) {
        await ipc.amend(path, message.trim() ? message.trim() : null);
        toast.success('Commit amended');
      } else {
        const label = message.trim().split('\n')[0].slice(0, 50);
        await useUndo.getState().tracked({
          path,
          kind: 'commit',
          label: `commit "${label}"`,
          action: () => ipc.commit(path, message.trim()),
        });
        toast.success('Committed');
      }
      setMessage('');
      setAmend(false);
      await refreshStatus();
      await reloadGraph(path);
      closeDialog();
    } catch (error) {
      toast.error(`Commit failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      committingRef.current = false;
      setCommitting(false);
    }
  };

  const canSubmit =
    !sequencerInProgress &&
    !committing &&
    (summary.trim() || amend) &&
    (stagedCount > 0 || amend || isMerge) &&
    !(amend && !amendReady);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && closeDialog()}>
      <DialogContent
        aria-describedby={undefined}
        className="flex w-[min(28rem,90vw)] max-w-none flex-col"
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && canSubmit) {
            event.preventDefault();
            void commit();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Commit box</DialogTitle>
          <DialogDescription>
            {amend
              ? 'Amend the tip commit. Leave the summary empty to keep the current message.'
              : stagedCount === 0 && !isMerge
                ? 'Stage files in Working Copy, then write the message here.'
                : 'Summary and description for the next commit.'}
          </DialogDescription>
        </DialogHeader>

        <EditableShell>
          <div className="relative flex items-center">
            <input
              ref={summaryRef}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  bodyRef.current?.focus();
                }
              }}
              placeholder={amend ? 'New summary (leave empty to keep current)' : 'Summary'}
              aria-label="Commit summary"
              spellCheck
              className="h-9 min-w-0 flex-1 bg-transparent px-3 text-sm font-medium text-foreground outline-none placeholder:font-normal placeholder:text-faint"
            />
          </div>
          <div className="mx-3 h-px bg-border-subtle" />
          <Textarea
            ref={bodyRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && body.length === 0) {
                e.preventDefault();
                summaryRef.current?.focus();
              }
            }}
            placeholder="Description — what changed and why  ·  ⌘⏎ to commit"
            aria-label="Commit description"
            className="min-h-[120px] resize-none rounded-none border-0 bg-transparent px-3 py-2 text-xs leading-relaxed text-foreground shadow-none focus-visible:border-0 focus-visible:ring-0"
          />
        </EditableShell>

        <DialogFooter className="mt-4 flex-wrap items-center gap-2 sm:justify-between">
          <label className="mr-auto flex cursor-pointer items-center gap-1.5 text-xs text-muted">
            <Checkbox checked={amend} onCheckedChange={(v) => setAmend(v === true)} />
            <MessageCircleReply className="size-3" /> Amend
          </label>
          <Button variant="ghost" onClick={closeDialog}>
            Cancel
          </Button>
          <Hint
            label={
              sequencerInProgress
                ? `Use Continue ${repo?.state === 'cherrypick' ? 'cherry-pick' : 'revert'} after resolving conflicts`
                : commitButtonHint({
                    committing,
                    summary,
                    amend,
                    amendReady,
                    stagedCount,
                    isMerge,
                  })
            }
          >
            <Button size="sm" disabled={!canSubmit} onClick={() => void commit()}>
              {committing ? (
                <Spinner className="text-primary-foreground" />
              ) : (
                <MessageCircleCheck className="size-3.5" />
              )}
              {amend
                ? `Amend commit${stagedCount > 0 ? ` ${stagedCount} file${stagedCount === 1 ? '' : 's'}` : ''}`
                : `Commit${stagedCount > 0 ? ` ${stagedCount} file${stagedCount === 1 ? '' : 's'}` : ''}`}
            </Button>
          </Hint>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
