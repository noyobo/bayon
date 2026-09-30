import { useSyncExternalStore } from 'react';

/** Changes file list. Commit lists use `commitStepScope`. */
export const WORKING_COPY_STEP = 'workingCopy';

export function commitStepScope(oid: string): string {
  return `commit:${oid}`;
}

export interface FileStepOrder {
  scope: string;
  paths: readonly string[];
}

const empty: FileStepOrder = { scope: '', paths: [] };
let current: FileStepOrder = empty;
const listeners = new Set<() => void>();

function samePaths(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function emit(next: FileStepOrder) {
  if (current.scope === next.scope && samePaths(current.paths, next.paths)) return;
  current = next;
  for (const listener of listeners) listener();
}

/** The on-screen file list (path sort, change groups, folder tree, filter, folds). */
export function publishFileStepOrder(scope: string, paths: readonly string[]) {
  emit({ scope, paths });
}

export function clearFileStepOrder(scope: string) {
  if (current.scope !== scope) return;
  emit(empty);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFileStepOrder(): FileStepOrder {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
}

/**
 * Walk the list the user is looking at. Engine order is the fallback when that
 * list is gone, or the open file is not one of its rows.
 */
export function fileStepSiblings(
  engineOrder: readonly string[],
  published: FileStepOrder,
  scope: string | null,
  path: string,
): readonly string[] {
  if (!scope || published.scope !== scope || !published.paths.includes(path)) return engineOrder;
  return published.paths;
}
