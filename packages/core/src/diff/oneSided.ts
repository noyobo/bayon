import type { FileDiff } from '../git/types';

/**
 * An added or deleted file has one populated side. Split columns and word
 * diff both compare a line against its counterpart, so neither has anything
 * to compare here.
 */
export function isOneSidedDiff(diff: Pick<FileDiff, 'status'> | null | undefined): boolean {
  return diff?.status === 'new' || diff?.status === 'deleted';
}
