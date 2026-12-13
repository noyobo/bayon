import type { PreviewFileState } from '@/core/ipc';
import type { FileViewTarget } from '@/features/ui/workspace';

/**
 * Revision the preview reads: the commit or range tip the dock is showing.
 * A range comparison reads its end side, which is what Diff does.
 */
export function previewReadRev(target: FileViewTarget | null): string | null {
  return target?.oid ?? target?.toOid ?? null;
}

export interface PreviewStateReaders {
  /** Presence and size at a revision; `null` reads the worktree (the index when staged). */
  fileState: (rev: string | null, staged: boolean) => Promise<PreviewFileState>;
  /** First parent of the revision on screen. */
  firstParent: (rev: string) => Promise<string | null>;
}

export interface PreviewReaders extends PreviewStateReaders {
  /** File text at a revision; `null` reads the worktree (the index when staged). */
  fileText: (rev: string | null, staged: boolean) => Promise<string | null>;
}

export interface PreviewText {
  text: string | null;
  /** Set when `text` is the last version of a file the read revision dropped. */
  deletedRev: string | null;
  /** Why there is no text: absent here, over the cap, or not text at all. */
  reason: PreviewFileState | 'binary' | null;
}

/**
 * Revision that still holds a file the revision on screen dropped, or `null`.
 *
 * Both sides are asked, never guessed from an empty read: the file has to be
 * absent where the dock is looking and present one revision back, which is what
 * separates a deletion from a rename, from a binary file, and from a file the
 * reader refused as too large. A range comparison answers with its start side,
 * so a file deleted between the two ends still renders.
 */
export async function deletedPreviewRev(
  readers: PreviewStateReaders,
  target: FileViewTarget,
  headOid: string | null,
): Promise<string | null> {
  const rev = previewReadRev(target);
  // A range reads its start, a commit its first parent, the working copy HEAD.
  const previous =
    target.fromOid ?? (rev ? await readers.firstParent(rev).catch(() => null) : headOid);
  if (!previous || previous === rev) return null;

  const [here, before] = await Promise.all([
    readers.fileState(rev, target.staged ?? false).catch(() => null),
    readers.fileState(previous, false).catch(() => null),
  ]);
  return here === 'missing' && before === 'present' ? previous : null;
}

/**
 * Text for a rendered preview. A deleted file has no text at the revision on
 * screen — the worktree, the commit, or a range's end — so read the revision
 * that still holds it instead of settling on an empty pane. When nothing can be
 * read, `reason` says which of the three it is so the pane can name it.
 */
export async function readPreviewText(
  readers: PreviewReaders,
  target: FileViewTarget,
  headOid: string | null,
): Promise<PreviewText> {
  const rev = previewReadRev(target);
  const text = await readers.fileText(rev, target.staged ?? false).catch(() => null);
  if (text != null) return { text, deletedRev: null, reason: null };

  const previous = await deletedPreviewRev(readers, target, headOid);
  if (previous) {
    const last = await readers.fileText(previous, false).catch(() => null);
    if (last != null) return { text: last, deletedRev: previous, reason: null };
  }

  const here = await readers.fileState(rev, target.staged ?? false).catch(() => null);
  return {
    text: null,
    deletedRev: null,
    reason: here === 'missing' || here === 'too_large' ? here : 'binary',
  };
}
