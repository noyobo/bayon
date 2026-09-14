import type { CommitInfo, RebaseTodoEntry } from '@angkorgit/core';
import { getSquashedCommitDescription } from '@angkorgit/core';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Spinner,
  Textarea,
} from '@angkorgit/design-system';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ipc } from '@/core/ipc';
import { useUndo } from '@/features/history/store';
import { useRepo } from '@/features/repository/store';
import { type DialogContext, type SquashCommitsPreset, useUi } from '@/features/ui/store';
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

  const onto = useMemo(() => {
    if (!preset) return null;
    return graphCommits.find((c) => c.oid === preset.squashOntoOid) ?? null;
  }, [preset, graphCommits]);

  const others = useMemo(() => {
    if (!preset) return [];
    return preset.toSquashOids
      .map((oid) => graphCommits.find((c) => c.oid === oid))
      .filter((c): c is CommitInfo => c !== undefined);
  }, [preset, graphCommits]);

  useEffect(() => {
    if (!preset || !onto) return;
    setSummary(onto.summary);
    setBody(getSquashedCommitDescription(others, onto));
    setExecuting(false);
  }, [preset, onto, others]);

  const execute = async () => {
    if (!preset || !path || !summary.trim()) return;
    setExecuting(true);
    try {
      const newestFirst = await ipc.rebaseCommits(path, preset.baseOid);
      if (!stillOpenFor(preset.baseOid, preset.squashOntoOid)) return;
      const squashSet = new Set([preset.squashOntoOid, ...preset.toSquashOids]);
      const oldestFirst = [...newestFirst].reverse();
      let seen = false;
      const todo: RebaseTodoEntry[] = oldestFirst.map((commit) => {
        if (!squashSet.has(commit.oid)) {
          return { oid: commit.oid, action: 'pick' as const };
        }
        if (!seen) {
          seen = true;
          return { oid: commit.oid, action: 'pick' as const };
        }
        return { oid: commit.oid, action: 'squash' as const };
      });
      const message = fullMessage(summary, body);
      for (let i = todo.length - 1; i >= 0; i--) {
        if (todo[i]!.action === 'squash') {
          todo[i] = { ...todo[i]!, message };
          break;
        }
        // Single-pair where onto is oldest: only pick — reword the pick.
        if (todo[i]!.action === 'pick' && squashSet.has(todo[i]!.oid)) {
          todo[i] = { oid: todo[i]!.oid, action: 'reword', message };
          break;
        }
      }
      // If we never attached a message (only picks outside set somehow), reword last squash-set pick.
      if (!todo.some((t) => t.message)) {
        for (let i = todo.length - 1; i >= 0; i--) {
          if (squashSet.has(todo[i]!.oid)) {
            todo[i] = { oid: todo[i]!.oid, action: 'reword', message };
            break;
          }
        }
      }

      await useUndo.getState().tracked({
        path,
        kind: 'rebase',
        label: `squash ${count} commits`,
        action: () => ipc.rebaseInteractive(path, preset.baseOid, todo),
      });
      toast.success(`Squashed ${count} commits`);
      closeDialog();
      await useRepo.getState().refresh();
      await useGraph.getState().reload(path);
    } catch (error) {
      toast.error(`Squash failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setExecuting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeDialog()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Squash {count} Commits</DialogTitle>
          <DialogDescription>
            These commits will be combined into one. Edit the message for the result.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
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
        </div>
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
