import type { PreviewSurface, WorkspaceLayoutMode } from './store';

/**
 * What the Inspector shows. Explicit because the older `inspectorOid: string | null`
 * made `null` mean both "nothing is selected" and "the subject is the working copy".
 * Those were one fact until Preview moved WIP off the Graph onto Changes (ADR-0024),
 * after which every reader had to re-derive the layout rule for itself.
 */
export type InspectorSubject =
  | { kind: 'none' }
  | { kind: 'workingCopy' }
  | { kind: 'commit'; oid: string }
  | { kind: 'stash'; oid: string };

/** Where an empty selection is read. `dirty` is `showsWip` — status files or provisional. */
export interface SubjectPlace {
  layout: WorkspaceLayoutMode;
  surface: PreviewSurface;
  dirty: boolean;
}

/** The one place a layout decides what an empty selection means. */
export function showsWorkingCopy(where: SubjectPlace): boolean {
  // Changes *is* the working copy surface, clean or not.
  if (where.layout === 'preview') return where.surface === 'changes';
  // Standard shows the working copy as a Graph row, which only exists when dirty.
  return where.dirty;
}

export function subjectForSelection(
  oid: string | null,
  where: SubjectPlace,
  isStash: (oid: string) => boolean,
): InspectorSubject {
  if (oid) return isStash(oid) ? { kind: 'stash', oid } : { kind: 'commit', oid };
  return showsWorkingCopy(where) ? { kind: 'workingCopy' } : { kind: 'none' };
}

/** The commit or stash oid; null for the working copy and for nothing. */
export function subjectOid(subject: InspectorSubject): string | null {
  return subject.kind === 'commit' || subject.kind === 'stash' ? subject.oid : null;
}

/** The trail builds a fresh object per step, so identity would always differ. */
export function sameSubject(a: InspectorSubject, b: InspectorSubject): boolean {
  return a.kind === b.kind && subjectOid(a) === subjectOid(b);
}
