import type { FileStatus } from './types';

/** Working-copy paths that never existed on HEAD have nothing to blame. */
export function canBlameWorkingCopy(
  file: Pick<FileStatus, 'staged' | 'unstaged'> & { origPath?: string | null },
): boolean {
  if (file.origPath) return true;
  return file.staged !== 'new' && file.unstaged !== 'untracked';
}

/** Why Blame stays open but empty. Null means try the engine. */
export function blameEmptyReason(
  file: (Pick<FileStatus, 'staged' | 'unstaged'> & { origPath?: string | null }) | undefined,
  rev: string | null,
): string | null {
  if (rev) return null;
  if (file && !canBlameWorkingCopy(file)) return 'This file has never been committed.';
  return null;
}
