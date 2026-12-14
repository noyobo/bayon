import {
  aiCapabilities,
  amendHasWork,
  commitButtonHint,
  commitNeedsSelection,
  commitSelectionFiles,
  joinCommitMessage,
  missingCommitSelection,
  splitCommitMessage,
} from '@bayon/core';
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EditableShell,
  Hint,
  Logo,
  Spinner,
  Textarea,
} from '@bayon/design-system';
import {
  Ban,
  MessageCircleCheck,
  MessageCircleDashedCheck,
  MessageCirclePlus,
  MessageCircleReply,
  WandSparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { getAiProvider, useAiReady } from '@/features/ai/client';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { ensureRepoProfile } from '@/features/settings/profiles';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { HeadCommitStrip } from './HeadCommitStrip';
import { EMPTY_COMMIT_CHOICES, useCommitSelection } from './selection-store';
import { useCommitDraft } from './store';

export function CommitBoxDialog() {
  const dialog = useUi((s) => s.dialog);
  const closeDialog = useUi((s) => s.closeDialog);
  const open = dialog === 'commitBox';
  const repo = useRepo((s) => s.repo);
  const status = useRepo((s) => s.status);
  const conflicts = useRepo((s) => s.conflicts);
  const refresh = useRepo((s) => s.refresh);
  const refreshStatus = useRepo((s) => s.refreshStatus);
  const reloadGraph = useGraph((s) => s.reload);
  const select = useGraph((s) => s.select);
  const headCommit = useGraph((s) => s.commits.find((c) => c.isHead) ?? s.commits[0] ?? null);
  const path = repo?.path ?? '';
  const sequencerInProgress = repo?.state === 'cherrypick' || repo?.state === 'revert';
  const reword = useCommitDraft((s) => (s.reword && s.reword.path === path ? s.reword : null));
  const message = useCommitDraft((s) =>
    reword ? reword.message : path ? (s.drafts[path] ?? '') : '',
  );
  const amend = useCommitDraft((s) => !!path && s.amendFor === path && !reword);
  const setMessage = (text: string) => {
    if (reword) useCommitDraft.getState().setRewordMessage(text);
    else if (path) useCommitDraft.getState().setDraft(path, text);
  };
  const [allowEmpty, setAllowEmpty] = useState(false);
  const setAmend = (value: boolean) => {
    if (value) setAllowEmpty(false);
    if (path) useCommitDraft.getState().setAmend(path, value);
  };
  const setEmpty = (value: boolean) => {
    if (value && path) useCommitDraft.getState().setAmend(path, false);
    setAllowEmpty(value);
  };
  const clearReword = () => useCommitDraft.getState().setReword(null);
  const { summary, body } = splitCommitMessage(message);
  const setSummary = (text: string) => setMessage(joinCommitMessage(text, body));
  const setBody = (text: string) => setMessage(joinCommitMessage(summary, text));
  const summaryRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);
  const aiReady = useAiReady();
  const [aiBusy, setAiBusy] = useState(false);
  const aiRunRef = useRef(0);

  useEffect(() => {
    setAiBusy(false);
    return () => {
      aiRunRef.current += 1;
    };
  }, [open, path, reword?.oid]);

  const choices = useCommitSelection((s) => s.repos[path] ?? EMPTY_COMMIT_CHOICES);
  const commitMode = useCommitSelection((s) => s.modes[path] ?? 'all');
  const selectionFiles = commitSelectionFiles(
    choices,
    status?.files ?? [],
    missingCommitSelection(commitMode),
  );
  const stagedCount = selectionFiles.length;
  const headMessage = headCommit ? joinCommitMessage(headCommit.summary, headCommit.body) : null;
  const amendReady = amendHasWork(message, headMessage, stagedCount);
  const isMerge = repo?.state === 'merge';

  useEffect(() => {
    if (!open) {
      setAllowEmpty(false);
      return;
    }
    const id = requestAnimationFrame(() => summaryRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open, reword?.oid]);

  useEffect(() => {
    if (allowEmpty && stagedCount > 0) setAllowEmpty(false);
  }, [allowEmpty, stagedCount]);

  const dismiss = () => {
    clearReword();
    setAllowEmpty(false);
    if (path) useCommitDraft.getState().setAmend(path, false);
    closeDialog();
  };

  const generateMessage = async () => {
    if (aiBusy) {
      aiRunRef.current += 1;
      setAiBusy(false);
      return;
    }
    if (!open || !path || !aiReady || reword || allowEmpty || committing || stagedCount === 0)
      return;
    const run = ++aiRunRef.current;
    const stillRunning = () =>
      aiRunRef.current === run &&
      useUi.getState().dialog === 'commitBox' &&
      useRepo.getState().repo?.path === path;
    setAiBusy(true);
    try {
      const patch = await ipc.commitSelectionPatch(path, selectionFiles);
      if (!stillRunning()) return;
      const generated = await aiCapabilities.generateCommitMessage(getAiProvider(), patch, {
        style: useSettings.getState().aiStyle.commit,
        branch: status?.branch ?? null,
      });
      if (!stillRunning()) return;
      if ((useCommitDraft.getState().drafts[path] ?? '') !== message) {
        toast.info('The commit message changed during generation — run it again');
        return;
      }
      useCommitDraft.getState().setDraft(path, generated);
    } catch (error) {
      if (stillRunning()) {
        toast.error(
          `AI request failed: ${(error as { message?: string } | null)?.message ?? String(error)}`,
        );
      }
    } finally {
      if (stillRunning()) setAiBusy(false);
    }
  };

  const commit = async () => {
    if (aiBusy) return;
    if (!path || sequencerInProgress) return;
    if (reword) {
      if (!summary.trim() || committingRef.current) return;
      committingRef.current = true;
      setCommitting(true);
      try {
        const newOid = await ipc.reword(path, reword.oid, message);
        toast.success('Commit message updated');
        // Close before refresh/reload so the spinner does not outlive the toast (#144).
        closeDialog();
        clearReword();
        await refresh();
        await reloadGraph(path);
        select(newOid);
      } catch (error) {
        toast.error(
          `Could not update the message: ${(error as { message?: string }).message ?? error}`,
        );
      } finally {
        committingRef.current = false;
        setCommitting(false);
      }
      return;
    }
    if (conflicts.length > 0) return;
    if (commitNeedsSelection({ stagedCount, amend, isMerge, allowEmpty })) {
      toast.info('Select some changes first');
      return;
    }
    if (!summary.trim() && !amend) return;
    if (amend && !amendReady) return;
    if (committingRef.current) return;
    if (!useCommitSelection.getState().begin(path)) return;
    committingRef.current = true;
    setCommitting(true);
    try {
      await ensureRepoProfile(path);
      if (amend) {
        await ipc.commitSelected(
          path,
          message.trim() ? message.trim() : null,
          true,
          selectionFiles,
        );
        toast.success('Commit amended');
      } else {
        await ipc.commitSelected(path, message.trim(), false, selectionFiles, allowEmpty);
        toast.success(allowEmpty ? 'Created empty commit' : 'Committed');
      }
      useCommitSelection.getState().finish(
        path,
        selectionFiles.map((file) => file.file),
      );
      setMessage('');
      setAmend(false);
      setAllowEmpty(false);
      closeDialog();
      await refreshStatus();
      await reloadGraph(path);
    } catch (error) {
      toast.error(`Commit failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      useCommitSelection.getState().finish(path);
      committingRef.current = false;
      setCommitting(false);
    }
  };

  const canSubmit = reword
    ? !committing && !aiBusy && summary.trim().length > 0
    : !sequencerInProgress &&
      conflicts.length === 0 &&
      !committing &&
      !aiBusy &&
      (summary.trim() || amend) &&
      (stagedCount > 0 || amend || allowEmpty || isMerge) &&
      !(amend && !amendReady);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="w-[min(28rem,90vw)] max-w-none"
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
            event.preventDefault();
            void commit();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{reword ? 'Edit message' : 'Commit box'}</DialogTitle>
          <DialogDescription>
            {reword
              ? 'Changes the commit message only. The tip keeps a dirty working tree; an earlier commit needs a clean tree.'
              : amend
                ? 'Amend the tip commit. Leave the summary empty to keep the current message.'
                : allowEmpty
                  ? 'Create a commit with no file changes.'
                  : stagedCount === 0 && !isMerge
                    ? 'Stage files in Working Copy, then write the message here — or check Empty.'
                    : 'Summary and description for the next commit.'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <EditableShell>
            <div className="flex items-center gap-1 pr-1.5">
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
                placeholder={
                  reword
                    ? 'Summary'
                    : amend
                      ? 'New summary (leave empty to keep current)'
                      : 'Summary'
                }
                aria-label="Commit summary"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck
                className="h-9 min-w-0 flex-1 bg-transparent pl-3 text-sm font-medium text-foreground outline-none placeholder:font-normal placeholder:text-faint"
              />
              <Hint
                triggerClassName="shrink-0"
                label={
                  aiBusy
                    ? 'Stop generating'
                    : !aiReady
                      ? 'AI unavailable — test the connection in Settings → AI'
                      : reword
                        ? 'AI generation is available for new commits and amendments'
                        : allowEmpty
                          ? 'AI generation needs selected changes'
                          : committing
                            ? 'Wait for the commit to finish'
                            : stagedCount === 0
                              ? 'Select some changes first'
                              : 'Generate message with AI'
                }
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={
                    aiBusy
                      ? 'Stop generating the commit message'
                      : 'Generate commit message with AI'
                  }
                  disabled={
                    !aiBusy &&
                    (!aiReady || reword !== null || allowEmpty || committing || stagedCount === 0)
                  }
                  onClick={() => void generateMessage()}
                >
                  {aiBusy ? (
                    <Logo size={14} animated="loop" className="logo-draw-loop" />
                  ) : (
                    <WandSparkles className="size-3.5 text-primary" />
                  )}
                </Button>
              </Hint>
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
              placeholder={
                reword
                  ? 'Description (optional)'
                  : 'Description — what changed and why  ·  ⌘⏎ to commit'
              }
              aria-label="Commit description"
              autoCapitalize="off"
              spellCheck
              className="min-h-[72px] resize-none rounded-none border-0 bg-transparent px-3 py-2 text-xs leading-relaxed text-foreground shadow-none focus-visible:border-0 focus-visible:ring-0"
            />
          </EditableShell>
        </DialogBody>

        <DialogFooter className="flex-nowrap sm:justify-between">
          {reword ? (
            <span className="mr-auto font-mono text-[11px] text-faint">
              {reword.oid.slice(0, 7)}
            </span>
          ) : (
            <div className="mr-auto flex min-w-0 items-center gap-panel-gap">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                <Checkbox
                  checked={amend}
                  onCheckedChange={(v) => setAmend(v === true)}
                  disabled={allowEmpty}
                />
                <MessageCircleReply className="size-3" /> Amend
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                <Checkbox
                  checked={allowEmpty}
                  onCheckedChange={(v) => setEmpty(v === true)}
                  disabled={amend || stagedCount > 0 || isMerge}
                />
                <MessageCirclePlus className="size-3" /> Empty
              </label>
            </div>
          )}
          <div className="flex shrink-0 items-center gap-panel-gap">
            <Hint label="Cancel">
              <Button variant="ghost" size="icon-sm" aria-label="Cancel" onClick={dismiss}>
                <Ban className="size-3.5" />
              </Button>
            </Hint>
            <Hint
              label={
                reword
                  ? committing
                    ? 'Saving…'
                    : !summary.trim()
                      ? 'Enter a summary'
                      : 'Save the new commit message'
                  : aiBusy
                    ? 'Wait for message generation to finish or stop it'
                    : sequencerInProgress
                      ? `Use Continue ${repo?.state === 'cherrypick' ? 'cherry-pick' : 'revert'} after resolving conflicts`
                      : commitButtonHint({
                          committing,
                          summary,
                          amend,
                          amendReady,
                          stagedCount,
                          isMerge,
                          allowEmpty,
                          hasConflicts: conflicts.length > 0,
                        })
              }
            >
              <Button size="sm" disabled={!canSubmit} onClick={() => void commit()}>
                {committing ? (
                  <Spinner className="text-primary-foreground" />
                ) : reword ? (
                  <MessageCircleDashedCheck className="size-3.5" />
                ) : (
                  <MessageCircleCheck className="size-3.5" />
                )}
                {reword
                  ? committing
                    ? 'Saving…'
                    : 'Save message'
                  : allowEmpty
                    ? 'Create empty commit'
                    : amend
                      ? `Amend commit${stagedCount > 0 ? ` ${stagedCount} file${stagedCount === 1 ? '' : 's'}` : ''}`
                      : `Commit${stagedCount > 0 ? ` ${stagedCount} file${stagedCount === 1 ? '' : 's'}` : ''}`}
              </Button>
            </Hint>
          </div>
        </DialogFooter>

        {amend && headCommit?.isHead && (
          <HeadCommitStrip
            mode="amending"
            appearance="flush"
            summary={headCommit.summary}
            shortOid={headCommit.shortOid}
            authorTime={headCommit.author.time}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
