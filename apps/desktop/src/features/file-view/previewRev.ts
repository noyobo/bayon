import type { FileStatus } from '@bayon/core';
import type { FileViewTarget } from '@/features/ui/workspace';

/**
 * Revision the preview reads: the commit or range tip the dock is showing.
 * A range comparison reads its end side, which is what Diff does.
 */
export function previewReadRev(target: FileViewTarget): string | null {
  return target.oid ?? target.toOid ?? null;
}

/**
 * True when the side the dock is reading is a working-copy deletion. A revision
 * read is not the worktree, so it never answers true here.
 */
export function previewTargetDeleted(
  target: FileViewTarget,
  file: string,
  files: readonly FileStatus[] | null,
): boolean {
  if (previewReadRev(target)) return false;
  const row = files?.find((entry) => entry.path === file);
  if (!row) return false;
  return (target.staged ? row.staged : row.unstaged) === 'deleted';
}

export interface PreviewReaders {
  /** File text at a revision; `null` reads the worktree (or the index when staged). */
  fileText: (rev: string | null, staged: boolean) => Promise<string | null>;
  /** Status the file has inside a commit: deleted, renamed, modified, new. */
  commitFileStatus: (rev: string) => Promise<'new' | 'modified' | 'deleted' | 'renamed'>;
  /** First parent of the revision on screen. */
  firstParent: (rev: string) => Promise<string | null>;
}

export interface PreviewText {
  text: string | null;
  /** Set when `text` is the last version of a file the read revision dropped. */
  deletedRev: string | null;
}

/**
 * Revision that still holds a file the revision on screen dropped, or `null`
 * when the target side is not a deletion.
 *
 * Whether the file is deleted is asked, not guessed: a huge or binary file also
 * reads as no text, and stale content mislabelled as "deleted" would be worse
 * than an empty pane. A range comparison answers null; its old side is a diff
 * question, not a file question.
 */
export async function deletedPreviewRev(
  readers: PreviewReaders,
  target: FileViewTarget,
  options: { headOid: string | null; worktreeDeleted: boolean },
): Promise<string | null> {
  const rev = previewReadRev(target);
  const dropped = target.fromOid
    ? false
    : rev
      ? await readers
          .commitFileStatus(rev)
          .then((status) => status === 'deleted')
          .catch(() => false)
      : options.worktreeDeleted;
  if (!dropped) return null;

  // A commit reads its first parent; the working copy reads HEAD.
  const previous = rev ? await readers.firstParent(rev).catch(() => null) : options.headOid;
  return previous && previous !== rev ? previous : null;
}

/**
 * Text for a rendered preview. A deleted file has no text at the revision on
 * screen — the worktree, the commit, or the index — so read the revision that
 * still holds it instead of settling on an empty pane.
 */
export async function readPreviewText(
  readers: PreviewReaders,
  target: FileViewTarget,
  options: { headOid: string | null; worktreeDeleted: boolean },
): Promise<PreviewText> {
  const rev = previewReadRev(target);
  const text = await readers.fileText(rev, target.staged ?? false).catch(() => null);
  if (text != null) return { text, deletedRev: null };

  const previous = await deletedPreviewRev(readers, target, options);
  if (!previous) return { text: null, deletedRev: null };

  const last = await readers.fileText(previous, false).catch(() => null);
  return last == null ? { text: null, deletedRev: null } : { text: last, deletedRev: previous };
}
