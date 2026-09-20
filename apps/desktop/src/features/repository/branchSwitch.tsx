import {
  Button,
  ChoiceCard,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@bayon/design-system';
import { Archive, ArrowRight } from 'lucide-react';
import { useRef } from 'react';
import { createPromptStore, usePromptHost } from '@/components/createPromptStore';
import { ipc } from '@/core/ipc';

export type BranchChangeStrategy = 'leave' | 'bring';

export interface BranchSwitchOperations {
  checkout: () => Promise<void>;
  stash: (message: string) => Promise<string>;
  popStash: (oid: string) => Promise<void>;
}

const useBranchSwitchPrompt = createPromptStore<
  { currentBranch: string; targetBranch: string },
  BranchChangeStrategy | null
>(null);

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
  const stashOid = await operations.stash(message);
  try {
    await operations.checkout();
  } catch (error) {
    await operations.popStash(stashOid);
    throw error;
  }
  if (restoreOnTarget) await operations.popStash(stashOid);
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
  checkout: () => Promise<void> = () => ipc.checkout(path, targetBranch),
): Promise<boolean> {
  const [repo, status] = await Promise.all([ipc.repoInfo(path), ipc.status(path)]);
  if (!repo.isDetached && repo.headBranch === targetBranch) return false;
  if (status.files.length === 0) {
    await checkout();
    return true;
  }

  const currentBranch = repo.headBranch ?? (repo.isDetached ? 'detached HEAD' : 'new repository');
  const operations = {
    checkout,
    stash: (message: string) => ipc.stashCreate(path, message, true),
    popStash: (oid: string) => ipc.stashPopOid(path, oid),
  };
  if (!canLeaveChangesOnCurrentBranch(repo)) {
    await performBranchCheckout('bring', currentBranch, targetBranch, operations);
    return true;
  }

  const strategy = await useBranchSwitchPrompt.getState().ask({ currentBranch, targetBranch });
  if (strategy === null) return false;

  await performBranchCheckout(strategy, currentBranch, targetBranch, operations);
  return true;
}

export function canLeaveChangesOnCurrentBranch(repo: {
  headBranch?: string | null;
  isDetached: boolean;
}): boolean {
  return Boolean(repo.headBranch) && !repo.isDetached;
}

export function BranchSwitchPromptHost() {
  const { request, settle, open, onOpenChange } = usePromptHost(useBranchSwitchPrompt, null);
  const leaveRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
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
          <DialogBody>
            <ChoiceCard
              ref={leaveRef}
              icon={<Archive className="text-muted" />}
              title="Stash changes before switching"
              description={`Keep your work from ${request.currentBranch} in the stash so you can recover it later.`}
              onClick={() => settle('leave')}
            />
            <ChoiceCard
              icon={<ArrowRight className="text-muted" />}
              title={`Bring my changes to ${request.targetBranch}`}
              description="Carry your in-progress work to the new branch."
              onClick={() => settle('bring')}
            />
          </DialogBody>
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
