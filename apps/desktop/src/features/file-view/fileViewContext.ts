import type { FileViewTarget } from '@/features/ui/workspace';

export type FileViewSessionKind = 'diff' | 'history' | 'blame' | 'multi' | 'preview';
export type DiffViewPurpose = 'working' | 'review';
export type DiffViewContext = {
  purpose: DiffViewPurpose;
  readingKey: string;
  /** Repository path, for media previews that must fetch bytes on demand. */
  repoPath?: string;
  /** The file target, carrying `staged` and `oid` for the same fetches. */
  target?: FileViewTarget;
};

/** One identity scheme for all reading-state families; layout does not change identity. */
export function fileViewSessionKey(
  repoPath: string,
  view: FileViewSessionKind,
  target: FileViewTarget,
  part?: string,
): string {
  return JSON.stringify([
    repoPath,
    view,
    target.path,
    target.oid ?? null,
    target.fromOid ?? null,
    target.toOid ?? null,
    target.staged ?? false,
    part ?? null,
  ]);
}

/** Only an uncommitted file in Diff has working-copy editing chrome. */
export function diffViewContext(
  repoPath: string,
  view: Exclude<FileViewSessionKind, 'blame'>,
  target: FileViewTarget,
): DiffViewContext {
  return {
    purpose:
      view === 'diff' && !target.oid && !target.fromOid && !target.toOid ? 'working' : 'review',
    readingKey: fileViewSessionKey(repoPath, view, target),
    repoPath,
    target,
  };
}

export function diffViewChrome(purpose: DiffViewPurpose, comparison: boolean = false) {
  const selectable = purpose === 'working' && !comparison;
  return {
    showChangeBar: selectable,
    splitGutterPosition: purpose === 'working' ? ('inner' as const) : ('left' as const),
    staging: selectable,
  };
}
