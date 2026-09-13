import type { FileStatus } from './types';

/** Working-copy paths that never existed on HEAD have nothing to blame. */
export function canBlameWorkingCopy(
  file: Pick<FileStatus, 'staged' | 'unstaged'> & { origPath?: string | null },
): boolean {
  if (file.origPath) return true;
  return file.staged !== 'new' && file.unstaged !== 'untracked';
}
