import { describe, expect, it } from 'bun:test';
import type { FileStatus } from '@bayon/core';
import {
  deletedPreviewRev,
  type PreviewReaders,
  previewReadRev,
  previewTargetDeleted,
  readPreviewText,
} from '../../apps/desktop/src/features/file-view/previewRev';
import type { FileViewTarget } from '../../apps/desktop/src/features/ui/workspace';

const target = (over: Partial<FileViewTarget> = {}): FileViewTarget => ({
  path: 'docs/notes.md',
  ...over,
});

/**
 * Fake readers over a revision → text map. A `null` revision is the worktree,
 * and it only answers when `worktree` is given (a deleted file has none).
 */
function readers(
  texts: Record<string, string>,
  options: { status?: 'new' | 'modified' | 'deleted' | 'renamed'; worktree?: string } = {},
) {
  const reads: Array<string | null> = [];
  const asks: string[] = [];
  const reader: PreviewReaders = {
    fileText: async (rev) => {
      reads.push(rev);
      if (rev === null) return options.worktree ?? null;
      return texts[rev] ?? null;
    },
    commitFileStatus: async (rev) => {
      asks.push(rev);
      return options.status ?? 'modified';
    },
    firstParent: async (rev) => `${rev}^`,
  };
  return { reader, reads, asks };
}

describe('previewTargetDeleted', () => {
  const row = (over: Partial<FileStatus>): FileStatus => ({
    path: 'docs/notes.md',
    origPath: null,
    staged: null,
    unstaged: null,
    ...over,
  });

  it('reads the side the dock shows', () => {
    const files = [
      row({ unstaged: 'deleted' }),
      row({ path: 'docs/staged.md', staged: 'deleted' }),
    ];
    expect(previewTargetDeleted(target(), 'docs/notes.md', files)).toBe(true);
    expect(previewTargetDeleted(target(), 'docs/staged.md', files)).toBe(false);
    expect(previewTargetDeleted(target({ staged: true }), 'docs/staged.md', files)).toBe(true);
  });

  it('never claims a deletion for a revision read', () => {
    const files = [row({ unstaged: 'deleted' })];
    expect(previewTargetDeleted(target({ oid: 'c1' }), 'docs/notes.md', files)).toBe(false);
  });

  it('treats a missing row or status as live', () => {
    expect(previewTargetDeleted(target(), 'docs/notes.md', null)).toBe(false);
    expect(previewTargetDeleted(target(), 'docs/notes.md', [row({ unstaged: 'modified' })])).toBe(
      false,
    );
  });
});

describe('previewReadRev', () => {
  it('reads the commit on screen, or the range end, and the worktree otherwise', () => {
    expect(previewReadRev(target({ oid: 'c1' }))).toBe('c1');
    expect(previewReadRev(target({ fromOid: 'a1', toOid: 'b2' }))).toBe('b2');
    expect(previewReadRev(target())).toBeNull();
  });
});

describe('deletedPreviewRev', () => {
  it('answers the last version only for a proven deletion', async () => {
    const worktree = readers({});
    expect(
      await deletedPreviewRev(worktree.reader, target(), { headOid: 'h1', worktreeDeleted: true }),
    ).toBe('h1');

    const modified = readers({}, { status: 'modified' });
    expect(
      await deletedPreviewRev(modified.reader, target({ oid: 'c1' }), {
        headOid: 'h1',
        worktreeDeleted: false,
      }),
    ).toBeNull();

    const range = readers({});
    expect(
      await deletedPreviewRev(range.reader, target({ fromOid: 'a1', toOid: 'b2' }), {
        headOid: 'h1',
        worktreeDeleted: true,
      }),
    ).toBeNull();
  });
});

describe('readPreviewText', () => {
  it('reads the revision on screen and stops there', async () => {
    const { reader, reads, asks } = readers({ c1: '# Commit one' });
    const result = await readPreviewText(reader, target({ oid: 'c1' }), {
      headOid: 'h1',
      worktreeDeleted: false,
    });
    expect(result).toEqual({ text: '# Commit one', deletedRev: null });
    expect(reads).toEqual(['c1']);
    expect(asks).toEqual([]);
  });

  it('renders the changed side of a modified file, never the previous one', async () => {
    const { reader, reads } = readers({ h1: '# Old' }, { worktree: '# New' });
    const result = await readPreviewText(reader, target(), {
      headOid: 'h1',
      worktreeDeleted: false,
    });
    expect(result).toEqual({ text: '# New', deletedRev: null });
    expect(reads).toEqual([null]);
  });

  it('falls back to HEAD for a working-copy deletion', async () => {
    const { reader, reads } = readers({ h1: '# Gone' });
    const result = await readPreviewText(reader, target(), {
      headOid: 'h1',
      worktreeDeleted: true,
    });
    expect(result).toEqual({ text: '# Gone', deletedRev: 'h1' });
    expect(reads).toEqual([null, 'h1']);
  });

  it('falls back to the first parent for a deleted commit', async () => {
    const { reader, reads } = readers({ 'c1^': '# Last version' }, { status: 'deleted' });
    const result = await readPreviewText(reader, target({ oid: 'c1' }), {
      headOid: 'h1',
      worktreeDeleted: false,
    });
    expect(result).toEqual({ text: '# Last version', deletedRev: 'c1^' });
    expect(reads).toEqual(['c1', 'c1^']);
  });

  it('keeps the empty pane for a file that is huge or binary, not removed', async () => {
    const commit = readers({}, { status: 'modified' });
    expect(
      await readPreviewText(commit.reader, target({ oid: 'c1' }), {
        headOid: 'h1',
        worktreeDeleted: false,
      }),
    ).toEqual({ text: null, deletedRev: null });
    expect(commit.reads).toEqual(['c1']);

    const worktree = readers({}, { worktree: undefined });
    expect(
      await readPreviewText(worktree.reader, target(), { headOid: 'h1', worktreeDeleted: false }),
    ).toEqual({ text: null, deletedRev: null });
    expect(worktree.reads).toEqual([null]);
  });

  it('leaves a range comparison alone', async () => {
    const { reader, reads, asks } = readers({});
    const result = await readPreviewText(reader, target({ fromOid: 'a1', toOid: 'b2' }), {
      headOid: 'h1',
      worktreeDeleted: true,
    });
    expect(result).toEqual({ text: null, deletedRev: null });
    expect(reads).toEqual(['b2']);
    expect(asks).toEqual([]);
  });

  it('stops when there is no older revision to read', async () => {
    const worktree = readers({});
    expect(
      await readPreviewText(worktree.reader, target(), { headOid: null, worktreeDeleted: true }),
    ).toEqual({ text: null, deletedRev: null });

    const root = readers({}, { status: 'deleted' });
    const noParent: PreviewReaders = { ...root.reader, firstParent: async () => null };
    expect(
      await readPreviewText(noParent, target({ oid: 'c1' }), {
        headOid: 'h1',
        worktreeDeleted: false,
      }),
    ).toEqual({ text: null, deletedRev: null });
  });
});
