import type { CommitInfo } from '@bayon/core';
import { getSquashedCommitDescription, planSquashTodo } from '@bayon/core';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Spinner,
  Textarea,
} from '@bayon/design-system';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import { type DialogContext, type SquashCommitsPreset, useUi } from '@/features/ui/store';
import { reloadAfterRewrite } from './reloadAfterRewrite';
import { useGraph } from './store';

function isSquashPreset(context: DialogContext): context is SquashCommitsPreset {
  return Boolean(
    context &&
      typeof context === 'object' &&
      'squashOntoOid' in context &&
      'toSquashOids' in context,
  );
}

function stillOpenFor(baseOid: string, onto: string): boolean {
  const ui = useUi.getState();
  if (ui.dialog !== 'squashCommits' || !isSquashPreset(ui.dialogContext)) return false;
  return ui.dialogContext.baseOid === baseOid && ui.dialogContext.squashOntoOid === onto;
}

function fullMessage(summary: string, body: string): string {
  const s = summary.trim();
  const b = body.trim();
  return b ? `${s}\n\n${b}` : s;
}

export function SquashCommitsDialog() {
  const repo = useRepo((s) => s.repo);
  const dialog = useUi((s) => s.dialog);
  const dialogContext = useUi((s) => s.dialogContext);
  const closeDialog = useUi((s) => s.closeDialog);
  const graphCommits = useGraph((s) => s.commits);

  const preset = dialog === 'squashCommits' && isSquashPreset(dialogContext) ? dialogContext : null;
  const open = Boolean(preset);
  const path = repo?.path ?? '';
  const count = preset ? preset.toSquashOids.length + 1 : 0;

  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [executing, setExecuting] = useState(false);

  const onto = preset ? (graphCommits.find((c) => c.oid === preset.squashOntoOid) ?? null) : null;

  const others = useMemo(
    () =>
      preset
        ? preset.toSquashOids
            .map((oid) => graphCommits.find((c) => c.oid === oid))
            .filter((c): c is CommitInfo => c !== undefined)
        : [],
    [preset, graphCommits],
  );

  const presetKey = preset
    ? `${preset.baseOid}\0${preset.squashOntoOid}\0${preset.toSquashOids.join('\0')}`
    : '';
  const prefilledKey = useRef('');
  useEffect(() => {
    if (!preset) {
      prefilledKey.current = '';
      return;
    }
    if (!onto || prefilledKey.current === presetKey) return;
    prefilledKey.current = presetKey;
    setSummary(onto.summary);
    setBody(getSquashedCommitDescription(others, onto));
  }, [preset, presetKey, onto, others]);

  const execute = async () => {
    if (!preset || !path || !summary.trim()) return;
    setExecuting(true);
    try {
      const newestFirst = await ipc.rebaseCommits(path, preset.baseOid);
      if (!stillOpenFor(preset.baseOid, preset.squashOntoOid)) return;
      const todo = planSquashTodo(newestFirst, preset.squashOntoOid, preset.toSquashOids);
      if (!todo) {
        toast.error('A selected commit is no longer in the reorder range');
        return;
      }
      const message = fullMessage(summary, body);
      for (let i = todo.length - 1; i >= 0; i--) {
        if (todo[i]!.action === 'squash') {
          todo[i] = { ...todo[i]!, message };
          break;
        }
      }

      await ipc.rebaseInteractive(path, preset.baseOid, todo);
      toast.success(`Squashed ${count} commits`);
      closeDialog();
      await reloadAfterRewrite(path);
    } catch (error) {
      toast.error(`Squash failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setExecuting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeDialog()}>
      <DialogContent className="max-w-dialog-lg">
        <DialogHeader>
          <DialogTitle>Squash {count} Commits</DialogTitle>
          <DialogDescription>
            These commits will be combined into one. Edit the message for the result.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Input
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Summary"
            aria-label="Squash commit summary"
            autoFocus
          />
          <Textarea
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Description"
            aria-label="Squash commit description"
            className="min-h-32 font-mono text-xs"
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={closeDialog} disabled={executing}>
            Cancel
          </Button>
          <Button disabled={executing || !summary.trim()} onClick={() => void execute()}>
            {executing && <Spinner className="size-3.5" />}
            Squash {count} Commits
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
