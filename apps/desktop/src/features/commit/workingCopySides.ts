import type { FileStatus } from '@bayon/core';

/** One working-copy list row. A file with both sides is two rows, so the dock can match one of them. */
export interface WorkingCopySide {
  file: FileStatus;
  staged: boolean;
}

export function workingCopySides(files: readonly FileStatus[]): WorkingCopySide[] {
  const sides: WorkingCopySide[] = [];
  for (const file of files) {
    if (file.staged) sides.push({ file, staged: true });
    if (file.unstaged || !file.staged) sides.push({ file, staged: false });
  }
  return sides;
}

export function sameWorkingCopySide(
  selected: { path: string; staged?: boolean } | null | undefined,
  side: WorkingCopySide,
): boolean {
  return !!selected && selected.path === side.file.path && !!selected.staged === side.staged;
}

/** Row chrome for one side. The other side stays on `file` for stage and discard. */
export function workingCopySideView(side: WorkingCopySide): FileStatus {
  return side.staged ? { ...side.file, unstaged: null } : { ...side.file, staged: null };
}
