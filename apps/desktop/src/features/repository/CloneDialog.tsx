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
} from '@bayon/design-system';
import { FolderOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ipc, listen, pickDirectory } from '@/core/ipc';
import { useSettings } from '@/features/settings/store';
import { type ClonePreset, type DialogContext, useUi } from '@/features/ui/store';
import { AccountRepositoryPicker, type RepositorySelection } from './AccountRepositoryPicker';

function clonePreset(ctx: DialogContext): ClonePreset | null {
  if (!ctx || typeof ctx === 'string' || !('url' in ctx) || !('into' in ctx)) return null;
  return ctx as ClonePreset;
}

export function CloneDialog({ onCloned }: { onCloned: (path: string) => void }) {
  const dialog = useUi((s) => s.dialog);
  const dialogContext = useUi((s) => s.dialogContext);
  const closeDialog = useUi((s) => s.closeDialog);
  const cloneRoot = useSettings((s) => s.cloneRoot);
  const setCloneRoot = useSettings((s) => s.setCloneRoot);
  const open = dialog === 'clone';
  const [mode, setMode] = useState<'url' | 'accounts'>('url');
  const [selected, setSelected] = useState<RepositorySelection | null>(null);
  const [url, setUrl] = useState('');
  const [into, setInto] = useState('');
  const [branch, setBranch] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [cancelRequested, setCancelRequested] = useState(false);
  const operationId = useRef<string | null>(null);
  const cancelRequestedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setMode('url');
      setSelected(null);
      setUrl('');
      setInto('');
      setBranch('');
      setProgress(null);
      setCancelRequested(false);
      operationId.current = null;
      cancelRequestedRef.current = false;
      return;
    }
    const preset = clonePreset(dialogContext);
    if (preset) {
      setMode('url');
      setUrl(preset.url);
      setInto(preset.into || cloneRoot || '');
      setBranch(preset.branch ?? '');
    } else if (cloneRoot) {
      setInto(cloneRoot);
    }
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    void listen('clone-progress', (payload) => {
      const event = payload as { operationId?: string; progress?: number };
      if (event.operationId === operationId.current && typeof event.progress === 'number') {
        setProgress(event.progress);
      }
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [open, dialogContext, cloneRoot]);

  const cloneUrl = mode === 'accounts' ? (selected?.repository.cloneUrl ?? '') : url.trim();
  const clone = async () => {
    if (operationId.current || !cloneUrl || !into.trim()) return;
    const id = crypto.randomUUID();
    operationId.current = id;
    cancelRequestedRef.current = false;
    setCancelRequested(false);
    setProgress(0);
    try {
      const name =
        mode === 'accounts' && selected
          ? selected.repository.fullName.split('/').pop()
          : cloneUrl
              .replace(/\.git$/, '')
              .split('/')
              .pop();
      const target = `${into.trim().replace(/\/$/, '')}/${name || 'repository'}`;
      const account =
        mode === 'accounts' && selected
          ? { host: selected.account.host, username: selected.account.username }
          : undefined;
      const path = await ipc.cloneRepository(cloneUrl, target, branch.trim() || null, id, account);
      if (cancelRequestedRef.current) return;
      setCloneRoot(into.trim().replace(/\/$/, ''));
      toast.success('Repository cloned');
      closeDialog();
      onCloned(path);
    } catch (error) {
      if (cancelRequestedRef.current) {
        toast.info('Clone cancelled');
        closeDialog();
      } else {
        toast.error(`Clone failed: ${(error as { message?: string }).message ?? error}`);
        setProgress(null);
      }
    } finally {
      operationId.current = null;
    }
  };

  const cancelClone = () => {
    const id = operationId.current;
    if (!id) {
      closeDialog();
      return;
    }
    if (cancelRequestedRef.current) return;
    cancelRequestedRef.current = true;
    setCancelRequested(true);
    void ipc.cancelClone(id);
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && cancelClone()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clone repository</DialogTitle>
          <DialogDescription>
            {mode === 'accounts'
              ? 'Choose a repository to clone using its saved account.'
              : 'Enter an HTTPS or SSH URL, or browse repositories from a saved account.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex gap-dialog-gap" role="group" aria-label="Clone source">
            <Button
              variant={mode === 'url' ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={mode === 'url'}
              disabled={progress !== null}
              onClick={() => setMode('url')}
            >
              URL
            </Button>
            <Button
              variant={mode === 'accounts' ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={mode === 'accounts'}
              disabled={progress !== null}
              onClick={() => setMode('accounts')}
            >
              Saved accounts
            </Button>
          </div>
          {mode === 'accounts' ? (
            <AccountRepositoryPicker
              selected={selected}
              onSelect={setSelected}
              disabled={progress !== null}
            />
          ) : (
            <Input
              autoFocus
              aria-label="Repository URL"
              placeholder="git@github.com:user/repo.git"
              value={url}
              disabled={progress !== null}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void clone();
              }}
            />
          )}
          <Input
            aria-label="Branch (optional)"
            placeholder="Branch (optional)"
            disabled={progress !== null}
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void clone();
            }}
          />
          <div className="flex gap-dialog-gap">
            <Input
              aria-label="Destination folder"
              placeholder="Destination folder"
              disabled={progress !== null}
              value={into}
              onChange={(e) => setInto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void clone();
              }}
            />
            <Button
              variant="secondary"
              size="icon"
              aria-label="Browse destination"
              disabled={progress !== null}
              onClick={async () => {
                const dir = await pickDirectory('Choose destination folder');
                if (dir) setInto(dir);
              }}
            >
              <FolderOpen />
            </Button>
          </div>
          {progress !== null && (
            <div className="flex flex-col gap-1">
              <div className="h-1.5 overflow-hidden rounded-pill bg-surface-raised">
                <div
                  className={`h-full rounded-pill bg-primary transition-[width] duration-300 ${progress === 0 ? 'animate-pulse' : ''}`}
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              <span className="text-xs text-muted">
                {progress === 0 ? 'Connecting…' : `Cloning… ${Math.round(progress)}%`}
              </span>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" disabled={cancelRequested} onClick={cancelClone}>
            {cancelRequested ? 'Cancelling…' : 'Cancel'}
          </Button>
          <Button
            onClick={() => void clone()}
            disabled={progress !== null || !cloneUrl || !into.trim()}
          >
            {progress !== null ? <Spinner className="text-primary-foreground" /> : null}
            Clone
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
