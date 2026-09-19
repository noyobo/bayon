import {
  createBranchStart,
  draftsFromRemotes,
  emptyRemoteDraft,
  planRemoteEdits,
  type RemoteDraft,
  remoteUrlProtocol,
  sortFilesByPath,
} from '@angkorgit/core';
import {
  Button,
  Checkbox,
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Hint,
  Input,
  Textarea,
} from '@angkorgit/design-system';
import { Cloud, CloudOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { FilePathLabel, PathTipLabel, pathTipClassName } from '@/components/FilePathLabel';
import { ipc, type OpOutcome } from '@/core/ipc';
import { useForge } from '@/features/forge/store';
import { useGraph } from '@/features/graph/store';
import { useUndo } from '@/features/history/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { toastOutcome } from '@/shared/toastOutcome';
import { useRepo } from './store';

export function RepoDialogs({ onDone }: { onDone: () => Promise<void> }) {
  const repo = useRepo((s) => s.repo);
  const dialog = useUi((s) => s.dialog);
  const rawContext = useUi((s) => s.dialogContext);
  const closeDialog = useUi((s) => s.closeDialog);
  const dialogContext = typeof rawContext === 'string' ? rawContext : null;
  const path = repo?.path ?? '';
  const cherryPickRecordOrigin = useSettings((s) => s.cherryPickRecordOrigin);
  const setCherryPickRecordOrigin = useSettings((s) => s.setCherryPickRecordOrigin);
  const graphCommits = useGraph((s) => s.commits);
  const pickOids =
    dialog !== 'cherryPick' || !rawContext
      ? []
      : typeof rawContext === 'string'
        ? [rawContext]
        : 'oids' in rawContext
          ? rawContext.oids
          : [];
  const pickCommits = pickOids.map((oid) => ({
    oid,
    summary: graphCommits.find((c) => c.oid === oid)?.summary,
  }));
  const cherryPickRef = useRef<HTMLButtonElement>(null);
  const stashPaths = sortFilesByPath(
    dialog === 'createStash' &&
      rawContext &&
      typeof rawContext !== 'string' &&
      'paths' in rawContext
      ? rawContext.paths
      : [],
    (p) => p,
  );

  const remotes = useRepo((s) => s.remotes);
  const remotesOpen = dialog === 'editRemotes';
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [checkout, setCheckout] = useState(true);
  const [includeUntracked, setIncludeUntracked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [remoteDrafts, setRemoteDrafts] = useState<RemoteDraft[]>([]);
  const [remoteDraftKey, setRemoteDraftKey] = useState(1);
  const remotePlan = planRemoteEdits(remotes, remoteDrafts);

  useEffect(() => {
    setName(dialog === 'rename' ? (dialogContext ?? '') : '');
    setMessage('');
    setCheckout(true);
    setIncludeUntracked(true);
    setBusy(false);
  }, [dialog, dialogContext]);

  useEffect(() => {
    if (!remotesOpen) return;
    setRemoteDrafts(draftsFromRemotes(useRepo.getState().remotes));
    setRemoteDraftKey(1);
  }, [remotesOpen]);

  const submitEditRemotes = async () => {
    if (!remotePlan.ok || busy) return;
    if (remotePlan.ops.length === 0) {
      closeDialog();
      return;
    }
    const removed = remotePlan.ops.filter((op) => op.kind === 'remove').map((op) => op.name);
    if (removed.length > 0) {
      const ok = await confirmDialog({
        title:
          removed.length === 1
            ? `Remove remote "${removed[0]}"?`
            : `Remove ${removed.length} remotes?`,
        description:
          'The remotes and their remote-tracking branches are removed from this repository. Nothing is deleted on the server.',
        list: removed.length > 1 ? removed : undefined,
        confirmLabel: removed.length === 1 ? 'Remove remote' : 'Remove remotes',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      for (const op of remotePlan.ops) {
        if (op.kind === 'remove') await ipc.remoteRemove(path, op.name);
        else if (op.kind === 'add') await ipc.remoteEdit(path, '', op.name, op.url);
        else await ipc.remoteEdit(path, op.from, op.name, op.url);
      }
      toast.success('Remotes updated');
      closeDialog();
      await onDone();
      void useForge.getState().load(true);
    } catch (error) {
      toast.error(`Could not update remotes: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (label: string, op: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await op();
      toast.success(`${label} done`);
      closeDialog();
      await onDone();
    } catch (error) {
      toast.error(`${label} failed: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  const submitCreateBranch = () => {
    if (!name.trim()) return;
    void submit('Create branch', () =>
      useUndo.getState().tracked({
        path,
        kind: 'branchCreate',
        label: `create branch ${name.trim()}`,
        extra: { branch: name.trim(), oid: dialogContext ?? repo?.headOid ?? '' },
        action: () => ipc.createBranch(path, name.trim(), dialogContext, checkout),
      }),
    );
  };

  const submitCreateTag = () => {
    if (!name.trim()) return;
    void submit('Create tag', () =>
      ipc.tagCreate(path, name.trim(), dialogContext, message.trim() || null),
    );
  };

  const submitStash = () => {
    void submit('Stash', () =>
      ipc.stashCreate(
        path,
        message.trim() || null,
        stashPaths.length > 0 || includeUntracked,
        stashPaths,
      ),
    );
  };

  const submitCherryPick = () => {
    if (busy || pickOids.length === 0) return;
    const oids = pickOids;
    setBusy(true);
    void (async () => {
      try {
        const outcome = (await useUndo.getState().tracked({
          path,
          kind: 'cherryPick',
          label:
            oids.length === 1
              ? `Cherry-pick ${oids[0].slice(0, 8)}`
              : `Cherry-pick ${oids.length} commits`,
          action: () =>
            oids.length === 1
              ? ipc.cherryPick(path, oids[0], cherryPickRecordOrigin)
              : ipc.cherryPickMany(path, oids, cherryPickRecordOrigin),
          shouldRecord: (r) => (r as OpOutcome | undefined)?.status === 'ok',
        })) as OpOutcome | undefined;
        toastOutcome(outcome, 'Cherry-pick done');
        closeDialog();
        await onDone();
      } catch (error) {
        toast.error(`Cherry-pick failed: ${(error as { message?: string }).message ?? error}`);
      } finally {
        setBusy(false);
      }
    })();
  };

  const submitRename = () => {
    const from = dialogContext ?? '';
    const to = name.trim();
    if (!to || to === from) return;
    void submit('Rename branch', () =>
      useUndo.getState().tracked({
        path,
        kind: 'branchRename',
        label: `rename ${from} → ${to}`,
        extra: { from, to },
        action: async () => {
          await ipc.renameBranch(path, from, to);
          useGraph.getState().retargetBranchFilter(from, to);
        },
      }),
    );
  };

  const branchStart = dialog === 'createBranch' ? createBranchStart(dialogContext, repo) : null;
  const branchDest = name.trim();
  const branchFrom =
    branchStart?.kind === 'branch' ? (
      <span className="font-mono">{branchStart.name}</span>
    ) : branchStart ? (
      <>
        commit <span className="font-mono">{branchStart.oid.slice(0, 8)}</span>
      </>
    ) : null;

  return (
    <>
      <Dialog open={dialog === 'createBranch'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create branch</DialogTitle>
            <DialogDescription>
              {branchFrom == null ? (
                'Name the new branch.'
              ) : branchDest ? (
                <>
                  {branchFrom}
                  {' → '}
                  <span className="font-mono">{branchDest}</span>
                </>
              ) : (
                <>New branch from {branchFrom}</>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Input
              autoFocus
              placeholder="feature/my-branch"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitCreateBranch();
              }}
            />
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <Checkbox checked={checkout} onCheckedChange={(v) => setCheckout(v === true)} />
              Checkout after creating
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button disabled={busy || !name.trim()} onClick={submitCreateBranch}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'createTag'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create tag</DialogTitle>
            <DialogDescription>
              {dialogContext ? `At commit ${dialogContext.slice(0, 8)}` : 'At the current HEAD'} —
              add a message for an annotated tag.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Input
              autoFocus
              placeholder="v1.0.0"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitCreateTag();
              }}
            />
            <Textarea
              placeholder="Tag message (optional)"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button disabled={busy || !name.trim()} onClick={submitCreateTag}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'createStash'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {stashPaths.length > 0 ? 'Stash selected changes' : 'Stash changes'}
            </DialogTitle>
            <DialogDescription>
              {stashPaths.length === 1
                ? 'Only this file is stashed. Everything else stays in your working copy.'
                : stashPaths.length > 1
                  ? `Only these ${stashPaths.length} files are stashed. Everything else stays in your working copy.`
                  : 'Save your working changes and restore a clean tree.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            {stashPaths.length > 0 && (
              <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded-md border border-border-subtle bg-surface-raised p-2 text-xs">
                {stashPaths.map((file) => (
                  <li key={file} className="min-w-0">
                    <Hint
                      label={<PathTipLabel path={file} />}
                      side="left"
                      align="start"
                      className={pathTipClassName}
                    >
                      <FilePathLabel path={file} />
                    </Hint>
                  </li>
                ))}
              </ul>
            )}
            <Input
              autoFocus
              placeholder="Stash message (optional)"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitStash();
              }}
            />
            {stashPaths.length === 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                <Checkbox
                  checked={includeUntracked}
                  onCheckedChange={(v) => setIncludeUntracked(v === true)}
                />
                Include untracked files
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={submitStash}>
              Stash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'rename'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename branch</DialogTitle>
            <DialogDescription>Renaming “{dialogContext}”.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitRename();
            }}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              disabled={busy || !name.trim() || name.trim() === dialogContext}
              onClick={submitRename}
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={remotesOpen} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit remotes</DialogTitle>
            <DialogDescription>
              HTTPS or SSH. The mark on each URL is detected from what you type, not a requirement —
              https://… and git@… are both fine. HTTPS uses saved accounts; SSH uses your agent and
              keys.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-[8rem_minmax(0,1fr)_1.75rem] items-center gap-2 px-0.5 text-xs text-muted">
              <span>Name</span>
              <span>URL</span>
              <span className="sr-only">Remove</span>
            </div>
            {remoteDrafts.map((row, index) => {
              const protocol = remoteUrlProtocol(row.url);
              const invalid = row.url.trim() !== '' && protocol == null;
              return (
                <div
                  key={row.key}
                  className="grid grid-cols-[8rem_minmax(0,1fr)_1.75rem] items-center gap-2"
                >
                  <Input
                    value={row.name}
                    onChange={(e) =>
                      setRemoteDrafts((rows) =>
                        rows.map((item) =>
                          item.key === row.key ? { ...item, name: e.target.value } : item,
                        ),
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void submitEditRemotes();
                    }}
                    placeholder="origin"
                    aria-label={`Remote name ${index + 1}`}
                    autoFocus={index === 0}
                  />
                  <div
                    className={cn(
                      'flex h-8 min-w-0 items-center rounded-md border bg-surface shadow-sm focus-within:ring-4',
                      invalid
                        ? 'border-danger/60 focus-within:ring-danger/15'
                        : 'border-border focus-within:border-primary/80 focus-within:ring-primary/15',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-full w-12 shrink-0 items-center justify-center border-r text-[10px] font-medium uppercase',
                        invalid ? 'border-danger/40 text-danger' : 'border-border text-muted',
                      )}
                    >
                      {protocol ?? 'url'}
                    </span>
                    <Input
                      value={row.url}
                      onChange={(e) =>
                        setRemoteDrafts((rows) =>
                          rows.map((item) =>
                            item.key === row.key ? { ...item, url: e.target.value } : item,
                          ),
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void submitEditRemotes();
                      }}
                      placeholder="https://github.com/user/repo.git"
                      className="h-full border-0 font-mono shadow-none focus-visible:ring-0"
                      aria-label={`Remote URL ${index + 1}`}
                      aria-invalid={invalid || undefined}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove remote row ${index + 1}`}
                    onClick={() =>
                      setRemoteDrafts((rows) =>
                        rows.length === 1
                          ? [emptyRemoteDraft(row.key)]
                          : rows.filter((item) => item.key !== row.key),
                      )
                    }
                  >
                    <CloudOff className="size-3.5" />
                  </Button>
                </div>
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => {
                const key = `new-${remoteDraftKey}`;
                setRemoteDraftKey((n) => n + 1);
                setRemoteDrafts((rows) => [...rows, emptyRemoteDraft(key)]);
              }}
            >
              <Cloud className="size-3.5" /> Add remote
            </Button>
            {!remotePlan.ok && <p className="text-xs text-danger">{remotePlan.error}</p>}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={closeDialog}>
              Cancel
            </Button>
            <Button disabled={busy || !remotePlan.ok} onClick={() => void submitEditRemotes()}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'cherryPick'} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cherryPickRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {pickOids.length > 1
                ? `Cherry-pick ${pickOids.length} commits`
                : 'Cherry-pick commit'}
            </DialogTitle>
            <DialogDescription>
              {pickOids.length > 1
                ? `Apply these commits, oldest first, as new commits on ${repo?.headBranch ?? 'the current branch'}.`
                : `Apply this commit as a new commit on ${repo?.headBranch ?? 'the current branch'}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded-md border border-border-subtle bg-surface-raised px-2.5 py-2 text-xs">
              {pickCommits.map((commit) => (
                <div key={commit.oid} className="flex items-baseline gap-2">
                  <span className="shrink-0 font-mono text-muted">{commit.oid.slice(0, 8)}</span>
                  <span className="truncate text-foreground">{commit.summary}</span>
                </div>
              ))}
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-muted">
              <Checkbox
                checked={cherryPickRecordOrigin}
                onCheckedChange={(v) => setCherryPickRecordOrigin(v === true)}
              />
              <span className="flex flex-col gap-0.5">
                <span>
                  {pickOids.length > 1
                    ? 'Reference the source commits'
                    : 'Reference the source commit'}
                </span>
                <span className="opacity-70">
                  Appends “(cherry picked from commit …)” to{' '}
                  {pickOids.length > 1 ? 'each new message' : 'the new message'}, like git
                  cherry-pick -x. Useful when backporting between shared branches.
                </span>
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>
              Cancel
            </Button>
            <Button ref={cherryPickRef} disabled={busy} onClick={submitCherryPick}>
              {pickOids.length > 1 ? `Cherry-pick ${pickOids.length} commits` : 'Cherry-pick'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
