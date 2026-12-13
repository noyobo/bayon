import { describe, expect, it } from 'bun:test';
import type { PreviewFileState } from '../../apps/desktop/src/core/ipc';
import {
  deletedPreviewRev,
  type PreviewReaders,
  previewReadRev,
  readPreviewText,
} from '../../apps/desktop/src/features/file-view/previewRev';
import type { FileViewTarget } from '../../apps/desktop/src/features/ui/workspace';

const target = (over: Partial<FileViewTarget> = {}): FileViewTarget => ({
  path: 'docs/notes.md',
  ...over,
});

/** `null` is the worktree, keyed as `worktree` so a fixture can name it. */
const key = (rev: string | null) => rev ?? 'worktree';

/**
 * Fake readers over revision → text and revision → state maps. A path that is
 * not in `states` reports `present`, so a test only names the sides it cares
 * about; `fileText` still decides what actually comes back.
 */
function readers(
  texts: Record<string, string> = {},
  states: Record<string, PreviewFileState> = {},
) {
  const reads: Array<string | null> = [];
  const stateCalls: Array<string | null> = [];
  const reader: PreviewReaders = {
    fileText: async (rev) => {
      reads.push(rev);
      return texts[key(rev)] ?? null;
    },
    fileState: async (rev) => {
      stateCalls.push(rev);
      return states[key(rev)] ?? 'present';
    },
    firstParent: async (rev) => `${rev}^`,
  };
  return { reader, reads, stateCalls };
}

describe('previewReadRev', () => {
  it('reads the commit on screen, or the range end, and the worktree otherwise', () => {
    expect(previewReadRev(target({ oid: 'c1' }))).toBe('c1');
    expect(previewReadRev(target({ fromOid: 'a1', toOid: 'b2' }))).toBe('b2');
    expect(previewReadRev(target())).toBeNull();
  });
});

describe('deletedPreviewRev', () => {
  it('answers the previous revision only when the file moved from present to missing', async () => {
    const worktree = readers({}, { worktree: 'missing', h1: 'present' });
    expect(await deletedPreviewRev(worktree.reader, target(), 'h1')).toBe('h1');

    const commit = readers({}, { c1: 'missing', 'c1^': 'present' });
    expect(await deletedPreviewRev(commit.reader, target({ oid: 'c1' }), 'h1')).toBe('c1^');

    const range = readers({}, { b2: 'missing', a1: 'present' });
    expect(
      await deletedPreviewRev(range.reader, target({ fromOid: 'a1', toOid: 'b2' }), 'h1'),
    ).toBe('a1');
  });

  it('stays quiet for a file that is still there, or gone on both sides', async () => {
    const present = readers({}, { worktree: 'present', h1: 'present' });
    expect(await deletedPreviewRev(present.reader, target(), 'h1')).toBeNull();

    // Deleted in HEAD too — nothing older to serve, and not a worktree deletion.
    const gone = readers({}, { worktree: 'missing', h1: 'missing' });
    expect(await deletedPreviewRev(gone.reader, target(), 'h1')).toBeNull();
  });

  it('stops when there is no older revision to ask', async () => {
    const noHead = readers({}, { worktree: 'missing' });
    expect(await deletedPreviewRev(noHead.reader, target(), null)).toBeNull();

    const root: PreviewReaders = { ...readers().reader, firstParent: async () => null };
    expect(await deletedPreviewRev(root, target({ oid: 'c1' }), 'h1')).toBeNull();
  });
});

describe('readPreviewText', () => {
  it('reads the revision on screen and stops there', async () => {
    const { reader, reads, stateCalls } = readers({ c1: '# Commit one' });
    const result = await readPreviewText(reader, target({ oid: 'c1' }), 'h1');
    expect(result).toEqual({ text: '# Commit one', deletedRev: null, reason: null });
    expect(reads).toEqual(['c1']);
    expect(stateCalls).toEqual([]);
  });

  it('renders the changed side of a modified file, never the previous one', async () => {
    const { reader, reads } = readers({ worktree: '# New', h1: '# Old' });
    const result = await readPreviewText(reader, target(), 'h1');
    expect(result).toEqual({ text: '# New', deletedRev: null, reason: null });
    expect(reads).toEqual([null]);
  });

  it('falls back to HEAD for a working-copy deletion', async () => {
    const { reader } = readers({ h1: '# Gone' }, { worktree: 'missing', h1: 'present' });
    const result = await readPreviewText(reader, target(), 'h1');
    expect(result).toEqual({ text: '# Gone', deletedRev: 'h1', reason: null });
  });

  it('falls back to the first parent for a deleted commit', async () => {
    const { reader } = readers({ 'c1^': '# Last version' }, { c1: 'missing', 'c1^': 'present' });
    const result = await readPreviewText(reader, target({ oid: 'c1' }), 'h1');
    expect(result).toEqual({ text: '# Last version', deletedRev: 'c1^', reason: null });
  });

  it('renders a file deleted inside a range from the range start', async () => {
    const { reader } = readers({ a1: '# Before' }, { b2: 'missing', a1: 'present' });
    const result = await readPreviewText(reader, target({ fromOid: 'a1', toOid: 'b2' }), 'h1');
    expect(result).toEqual({ text: '# Before', deletedRev: 'a1', reason: null });
  });

  it('names why a file has nothing to render', async () => {
    const large = readers({}, { c1: 'too_large', 'c1^': 'present' });
    expect((await readPreviewText(large.reader, target({ oid: 'c1' }), 'h1')).reason).toBe(
      'too_large',
    );

    const binary = readers({}, { c1: 'present', 'c1^': 'present' });
    expect((await readPreviewText(binary.reader, target({ oid: 'c1' }), 'h1')).reason).toBe(
      'binary',
    );

    const gone = readers({}, { worktree: 'missing', h1: 'missing' });
    expect((await readPreviewText(gone.reader, target(), 'h1')).reason).toBe('missing');
  });
});
