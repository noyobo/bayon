import type { PreviewSurface } from './store';

/**
 * What the Inspector shows. Explicit because the older `inspectorOid: string | null`
 * made `null` mean both "nothing is selected" and "the subject is the working copy".
 * Changes is the working copy; History's empty selection is nothing (ADR-0025, ADR-0026).
 */
export type InspectorSubject =
  | { kind: 'none' }
  | { kind: 'workingCopy' }
  | { kind: 'commit'; oid: string }
  | { kind: 'stash'; oid: string };

/** Where an empty selection is read. */
export interface SubjectPlace {
  surface: PreviewSurface;
}

/** The one place a surface decides what an empty selection means. */
export function showsWorkingCopy(where: SubjectPlace): boolean {
  return where.surface === 'changes';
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
