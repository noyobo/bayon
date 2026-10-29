import { compareBranchNames, parentDirectory, suggestWorktreePath } from '@bayon/core';
import {
  Button,
  Checkbox,
  cn,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@bayon/design-system';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@bayon/design-system/select';
import { FolderOpen, FolderTree } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ipc, pickDirectory } from '@/core/ipc';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { type CreateWorktreePreset, useUi } from '@/features/ui/store';
import { basename } from '@/shared/utils';

type Mode = 'existing' | 'new';

export function CreateWorktreeDialog() {
  const repo = useRepo((s) => s.repo);
  const branches = useRepo((s) => s.branches);
  const worktrees = useRepo((s) => s.worktrees);
  const refresh = useRepo((s) => s.refresh);
  const graphCommits = useGraph((s) => s.commits);
  const dialog = useUi((s) => s.dialog);
  const rawContext = useUi((s) => s.dialogContext);
  const closeDialog = useUi((s) => s.closeDialog);
  const worktreeRoot = useSettings((s) => s.worktreeRoot);
  const setWorktreeRoot = useSettings((s) => s.setWorktreeRoot);
  const open = dialog === 'createWorktree';
  const preset: CreateWorktreePreset | null =
    open &&
    rawContext &&
    typeof rawContext === 'object' &&
    !('oids' in rawContext) &&
    !('baseOid' in rawContext) &&
    !('paths' in rawContext)
      ? rawContext
      : null;

  const path = repo?.path ?? '';
  const mainPath = repo?.mainPath ?? repo?.path ?? '';
  const repoName = basename(mainPath) || 'worktree';
  const defaultParent = worktreeRoot ?? parentDirectory(mainPath);

  const [mode, setMode] = useState<Mode>('new');
  const [existingBranch, setExistingBranch] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [directory, setDirectory] = useState('');
  const [openAfter, setOpenAfter] = useState(true);
  const [busy, setBusy] = useState(false);
  const directoryTouched = useRef(false);

  const heldBranches = new Map<string, string>();
  for (const wt of worktrees) if (wt.branch) heldBranches.set(wt.branch, wt.name);

  const locals = branches
    .filter((b) => !b.isRemote && !heldBranches.has(b.name) && !b.isHead)
    .sort((a, b) => compareBranchNames(a.name, b.name));
  const localNames = new Set(branches.filter((b) => !b.isRemote).map((b) => b.name));
  const remotes = branches
    .filter((b) => {
      if (!b.isRemote) return false;
      const local = b.name.split('/').slice(1).join('/');
      return !localNames.has(local) && !heldBranches.has(local);
    })
    .sort((a, b) => compareBranchNames(a.name, b.name));
  const availableBranches = [...locals, ...remotes];

  const baseOid = preset?.oid ?? null;
  const baseSummary = baseOid
    ? (graphCommits.find((c) => c.oid === baseOid)?.summary ?? null)
    : null;

  useEffect(() => {
    if (!open) return;
    directoryTouched.current = false;
    setBusy(false);
    setOpenAfter(true);
    setNewBranch('');
    if (preset?.branch) {
      setMode('existing');
      setExistingBranch(preset.branch);
    } else {
      setMode('new');
      setExistingBranch('');
    }
  }, [open, preset?.branch, preset?.oid]);

  const branch = mode === 'existing' ? existingBranch : newBranch.trim();
  const effectiveBranch =
    mode === 'existing'
      ? existingBranch
          .split('/')
          .slice(
            existingBranch.includes('/') &&
              branches.find((b) => b.name === existingBranch)?.isRemote
              ? 1
              : 0,
          )
          .join('/')
      : branch;

  useEffect(() => {
    if (!open || directoryTouched.current) return;
    setDirectory(suggestWorktreePath(defaultParent, repoName, effectiveBranch || 'new'));
  }, [open, defaultParent, repoName, effectiveBranch]);

  const canSubmit = !busy && branch.length > 0 && directory.trim().length > 0;

  const submit = async () => {
    if (!canSubmit || !repo) return;
    setBusy(true);
    try {
      const created = await ipc.worktreeAdd(path, {
        directory: directory.trim(),
        branch,
        createBranch: mode === 'new',
        base: mode === 'new' ? baseOid : null,
      });
      setWorktreeRoot(parentDirectory(created));
      toast.success(`Worktree ready · ${basename(created)}`, {
        description:
          'Ignored files such as node_modules are not copied. Run your install step in its terminal when you need it.',
      });
      closeDialog();
      if (openAfter) {
        await useRepo.getState().open(created);
      } else {
        await refresh();
      }
    } catch (error) {
      toast.error(`Could not create worktree: ${(error as { message?: string }).message ?? error}`);
    } finally {
      setBusy(false);
    }
  };

  const browse = async () => {
    const dir = await pickDirectory('Choose where to create the worktree');
    if (!dir) return;
    directoryTouched.current = true;
    setDirectory(suggestWorktreePath(dir, repoName, effectiveBranch || 'new'));
  };

  const baseLabel = baseOid
    ? `${baseOid.slice(0, 8)}${baseSummary ? ` · ${baseSummary}` : ''}`
    : (repo?.headBranch ?? 'the current HEAD');

  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeDialog()}>
      <DialogContent className="max-w-dialog-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderTree className="size-4 text-primary" />
            New worktree
          </DialogTitle>
          <DialogDescription>
            A second folder for this repository with its own checked-out branch. Work on two things
            at once without stashing, and keep every commit in the same history.
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="new">New branch</TabsTrigger>
              <TabsTrigger value="existing">Existing branch</TabsTrigger>
            </TabsList>
          </Tabs>

          {mode === 'new' ? (
            <FormField label="Branch name">
              <Input
                autoFocus
                placeholder="feature/parallel-task"
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submit();
                }}
                className="font-mono"
              />
              <span className="text-[11px] text-faint [overflow-wrap:anywhere]">
                Starts from {baseLabel}.
              </span>
            </FormField>
          ) : (
            <FormField label="Branch">
              <Select value={existingBranch} onValueChange={setExistingBranch}>
                <SelectTrigger className="h-9 font-mono">
                  <SelectValue placeholder="Choose a branch" />
                </SelectTrigger>
                <SelectContent>
                  {availableBranches.length === 0 && (
                    <div className="px-2 py-1.5 text-xs text-faint">
                      Every branch is already checked out somewhere.
                    </div>
                  )}
                  {availableBranches.map((b) => (
                    <SelectItem key={b.name} value={b.name}>
                      <span className="font-mono">{b.name}</span>
                      {b.isRemote && <span className="ml-2 text-[10px] text-faint">remote</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-[11px] text-faint">
                Branches already open in a worktree are not listed; git allows one folder per
                branch.
              </span>
            </FormField>
          )}

          <FormField label="Folder">
            <div className="flex gap-dialog-gap">
              <Input
                value={directory}
                onChange={(e) => {
                  directoryTouched.current = true;
                  setDirectory(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submit();
                }}
                placeholder="/path/to/new-folder"
                className="font-mono"
              />
              <Button
                variant="secondary"
                size="icon"
                aria-label="Browse for a parent folder"
                onClick={() => void browse()}
              >
                <FolderOpen />
              </Button>
            </div>
            <span className="text-[11px] text-faint">
              Created next to the repository by default. The folder must not exist yet.
            </span>
          </FormField>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
            <Checkbox checked={openAfter} onCheckedChange={(v) => setOpenAfter(v === true)} />
            Open it in a new tab
          </label>
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={closeDialog}>
            Cancel
          </Button>
          <Button
            disabled={!canSubmit}
            onClick={() => void submit()}
            className={cn(busy && 'gap-2')}
          >
            {busy ? <Spinner className="text-primary-foreground" /> : null}
            Create worktree
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
