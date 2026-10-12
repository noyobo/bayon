import { describe, expect, it } from 'bun:test';
import type { CommitFileInfo, FileDiff } from '@bayon/core';
import { prepareCommitReview } from '../../apps/desktop/src/core/prepareCommitReview';

function file(path: string): CommitFileInfo {
  return {
    path,
    oldPath: null,
    status: 'modified',
    additions: 1,
    deletions: 1,
    isBinary: false,
    isImage: false,
  };
}

describe('commit selection resource preparation', () => {
  it('starts preferred Diff and text together before either finishes', async () => {
    const calls: string[] = [];
    let finishDiff!: (diff: FileDiff) => void;
    let finishText!: (text: string) => void;
    const preparation = prepareCommitReview('/repo', 'oid', 'bun.lock', true, () => true, {
      commitFiles: async () => [file('a.ts'), file('bun.lock')],
      commitFileDiff: async (repo, oid, path, _oldPath, _context, ignore) => {
        calls.push(`diff:${repo}:${oid}:${path}:${ignore}`);
        return new Promise((resolve) => {
          finishDiff = resolve;
        });
      },
      diffFileText: async (repo, path, rev) => {
        calls.push(`text:${repo}:${rev}:${path}`);
        return new Promise((resolve) => {
          finishText = resolve;
        });
      },
    });
    await Promise.resolve();
    expect(calls).toEqual(['diff:/repo:oid:bun.lock:true', 'text:/repo:oid:bun.lock']);
    const diff = { ...file('bun.lock'), hunks: [], oldBytes: null, newBytes: null };
    finishDiff(diff);
    finishText('lockfile');
    expect(await preparation).toBe(diff);
  });

  it('does not read file bodies after a superseded manifest finishes', async () => {
    let current = true;
    let release!: (files: CommitFileInfo[]) => void;
    const preparation = prepareCommitReview('/repo', 'old', undefined, false, () => current, {
      commitFiles: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
      commitFileDiff: async () => {
        throw new Error('Superseded body read');
      },
      diffFileText: async () => {
        throw new Error('Superseded text read');
      },
    });
    current = false;
    release([file('bun.lock')]);
    expect(await preparation).toBeNull();
  });
});
