import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@angkorgit/design-system';
import { Archive, ArrowRight } from 'lucide-react';
import { useRef } from 'react';
import { create } from 'zustand';
import { ipc } from '@/core/ipc';

export type BranchChangeStrategy = 'leave' | 'bring';

export interface BranchSwitchOperations {
  checkout: () => Promise<void>;
  stash: (message: string) => Promise<void>;
  popStash: () => Promise<void>;
}

interface BranchSwitchRequest {
  currentBranch: string;
  targetBranch: string;
  resolve: (strategy: BranchChangeStrategy | null) => void;
}

interface BranchSwitchPromptState {
  request: BranchSwitchRequest | null;
  ask: (currentBranch: string, targetBranch: string) => Promise<BranchChangeStrategy | null>;
  settle: (strategy: BranchChangeStrategy | null) => void;
}

const useBranchSwitchPrompt = create<BranchSwitchPromptState>((set, get) => ({
  request: null,
  ask: (currentBranch, targetBranch) =>
    new Promise((resolve) => {
      get().request?.resolve(null);
      set({ request: { currentBranch, targetBranch, resolve } });
    }),
  settle: (strategy) => {
    get().request?.resolve(strategy);
    set({ request: null });
  },
}));

export function isLocalChangesConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'conflict'
  );
}

async function stashThenCheckout(
  currentBranch: string,
  targetBranch: string,
  restoreOnTarget: boolean,
  operations: BranchSwitchOperations,
): Promise<void> {
  const message = restoreOnTarget
    ? `Switch branch: bring changes to ${targetBranch}`
    : `Switch branch: leave changes on ${currentBranch}`;
  await operations.stash(message);
  try {
    await operations.checkout();
  } catch (error) {
    await operations.popStash();
    throw error;
  }
  if (restoreOnTarget) await operations.popStash();
}

export async function performBranchCheckout(
  strategy: BranchChangeStrategy,
  currentBranch: string,
  targetBranch: string,
  operations: BranchSwitchOperations,
): Promise<void> {
  if (strategy === 'leave') {
    await stashThenCheckout(currentBranch, targetBranch, false, operations);
    return;
  }

  try {
    await operations.checkout();
  } catch (error) {
    if (!isLocalChangesConflict(error)) throw error;
    await stashThenCheckout(currentBranch, targetBranch, true, operations);
  }
}

/**
 * GitHub Desktop-style branch checkout: ask where dirty work should go, and
 * only create a transient stash when a safe checkout cannot carry it directly.
 */
export async function checkoutBranchWithChanges(
  path: string,
  targetBranch: string,
): Promise<boolean> {
  const [repo, status] = await Promise.all([ipc.repoInfo(path), ipc.status(path)]);
  if (!repo.isDetached && repo.headBranch === targetBranch) return false;
  if (status.files.length === 0) {
    await ipc.checkout(path, targetBranch);
    return true;
  }

  const currentBranch = repo.headBranch ?? 'detached HEAD';
  const operations = {
    checkout: () => ipc.checkout(path, targetBranch),
    stash: (message: string) => ipc.stashCreate(path, message, true),
    popStash: () => ipc.stashPop(path, 0),
  };
  if (!repo.headBranch) {
    await performBranchCheckout('bring', currentBranch, targetBranch, operations);
    return true;
  }

  const strategy = await useBranchSwitchPrompt.getState().ask(currentBranch, targetBranch);
  if (strategy === null) return false;

  await performBranchCheckout(strategy, currentBranch, targetBranch, operations);
  return true;
}

export function BranchSwitchPromptHost() {
  const { request, settle } = useBranchSwitchPrompt();
  const leaveRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && settle(null)}>
      <DialogContent
        className="max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          leaveRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Switch branch</DialogTitle>
          <DialogDescription>You have uncommitted changes. Where should they go?</DialogDescription>
        </DialogHeader>
        {request && (
          <div className="grid gap-2">
            <Button
              ref={leaveRef}
              variant="outline"
              className="h-auto justify-start whitespace-normal p-3 text-left"
              onClick={() => settle('leave')}
            >
              <Archive className="text-muted" />
              <span>
                <span className="block">Leave my changes on {request.currentBranch}</span>
                <span className="block text-xs font-normal text-muted">
                  Stash your work here so you can return to it later.
                </span>
              </span>
            </Button>
            <Button
              variant="outline"
              className="h-auto justify-start whitespace-normal p-3 text-left"
              onClick={() => settle('bring')}
            >
              <ArrowRight className="text-muted" />
              <span>
                <span className="block">Bring my changes to {request.targetBranch}</span>
                <span className="block text-xs font-normal text-muted">
                  Carry your in-progress work to the new branch.
                </span>
              </span>
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => settle(null)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
