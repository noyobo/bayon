import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canUnstageFromCommit } from '@bayon/core';
import {
  DEMO_PROTECTED_BRANCH_PATH,
  demoCommitFiles,
  demoUnpushedOids,
  demoUnstageFileFromCommit,
  demoWorld,
} from '@/core/demo';

const root = join(import.meta.dir, '../..');

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8');
}

const clean = {
  isHead: true,
  unpushed: true,
  parentCount: 1,
  status: 'modified',
  trackedDirty: false,
  operationInProgress: false,
};

describe('unstage a file out of an unpushed HEAD commit (#166)', () => {
  it('refuses every state that cannot be rewritten', () => {
    expect(canUnstageFromCommit(clean)).toEqual({ ok: true });
    expect(canUnstageFromCommit({ ...clean, isHead: false })).toEqual({
      ok: false,
      reason: 'Only the most recent commit can be changed',
    });
    expect(canUnstageFromCommit({ ...clean, unpushed: false })).toEqual({
      ok: false,
      reason: 'This commit is already pushed — revert it instead',
    });
    expect(canUnstageFromCommit({ ...clean, parentCount: 2 })).toEqual({
      ok: false,
      reason: 'Merge commits and the first commit cannot be changed',
    });
    expect(canUnstageFromCommit({ ...clean, parentCount: 0 })).toEqual({
      ok: false,
      reason: 'Merge commits and the first commit cannot be changed',
    });
    expect(canUnstageFromCommit({ ...clean, status: 'new' })).toEqual({
      ok: false,
      reason: 'Only a modified file can be taken out of a commit',
    });
    expect(canUnstageFromCommit({ ...clean, status: 'deleted' })).toEqual({
      ok: false,
      reason: 'Only a modified file can be taken out of a commit',
    });
    expect(canUnstageFromCommit({ ...clean, status: 'renamed' })).toEqual({
      ok: false,
      reason: 'Only a modified file can be taken out of a commit',
    });
    expect(canUnstageFromCommit({ ...clean, trackedDirty: true })).toEqual({
      ok: false,
      reason: 'Commit or stash your changes first',
    });
    expect(canUnstageFromCommit({ ...clean, operationInProgress: true })).toEqual({
      ok: false,
      reason: 'Finish or abort the operation in progress first',
    });
  });

  it('names the blocking reason the user can act on', () => {
    // Not the tip is the answer the user can act on first: pick the tip commit.
    expect(canUnstageFromCommit({ ...clean, isHead: false, unpushed: false })).toEqual({
      ok: false,
      reason: 'Only the most recent commit can be changed',
    });
  });

  it('runs the whole stack: engine, IPC, demo world', () => {
    expect(read('apps/desktop/src-tauri/src/core/commit.rs')).toContain('pub fn unstage_file(');
    expect(read('apps/desktop/src-tauri/src/commands.rs')).toContain(
      'pub async fn commit_unstage_file',
    );
    expect(read('apps/desktop/src-tauri/src/lib.rs')).toContain('commands::commit_unstage_file');
    expect(read('apps/desktop/src/core/ipc.ts')).toContain("'commit_unstage_file'");
    expect(read('apps/desktop/src/core/demo.ts')).toContain(
      'export function demoUnstageFileFromCommit',
    );
  });

  it('rebuilds HEAD from the index and rolls the index back on failure', () => {
    const engine = read('apps/desktop/src-tauri/src/core/commit.rs');
    const body = engine.slice(engine.indexOf('pub fn unstage_file('));
    expect(body).toContain('reset_default(Some(parent.as_object()), [file])');
    expect(body).toContain('amend(path, None, false)');
    expect(body).toContain('ResetType::Mixed');
  });

  it('puts the file back in the demo working copy, not just out of the commit', () => {
    const demo = read('apps/desktop/src/core/demo.ts');
    expect(demo).toContain('unstagedFromCommit.add(');
    expect(demo).toContain("row.unstaged = 'modified'");
    // The fixture has to prove something: the commit list must read the removal.
    expect(demo).toContain('function commitFilesFor(oid?: string)');
    expect(demo).toContain('!removed.has(unstagedFromCommitKey(oid, file.path))');
  });

  it('offers the action in the commit file menu with a reason when disabled', () => {
    const details = read('apps/desktop/src/features/inspector/CommitDetails.tsx');
    expect(details).toContain('Take out of commit');
    expect(details).toContain('const unstageTarget = fileMenu');
    expect(details).toContain('unstageFromCommitGate(unstageTarget)');
    expect(details).toContain('unstageFileFromCommit(unstageTarget)');
    // Disabled rows still tip: the hint carries the gate reason.
    expect(details).toContain('unstageGate.reason');

    const runner = read('apps/desktop/src/features/inspector/unstageFromCommit.ts');
    expect(runner).toContain('confirmDialog(');
    expect(runner).toContain('showChanges()');
    expect(runner).toContain('useGraph.getState().reload(repoPath)');
  });

  it('is reachable in demo mode on a repo that is clean and ahead', () => {
    // The gate needs a clean tracked tree AND an unpushed tip. bayon and
    // temple-ui are dirty, notes is synced: protected-branch is the shape.
    const repo = DEMO_PROTECTED_BRANCH_PATH;
    const world = demoWorld(repo);
    const trackedDirty = world.files.some(
      (file) =>
        (file.staged !== null && file.staged !== 'untracked') ||
        (file.unstaged !== null && file.unstaged !== 'untracked'),
    );
    expect(trackedDirty).toBe(false);

    const tip = demoUnpushedOids(repo)[0]!;
    const before = demoCommitFiles(tip, repo);
    const target = before.find((file) => file.status === 'modified')!;
    const existed = world.files.some((file) => file.path === target.path);
    try {
      demoUnstageFileFromCommit(repo, tip, target.path);
      const after = demoCommitFiles(tip, repo);
      expect(after).toHaveLength(before.length - 1);
      expect(after.some((file) => file.path === target.path)).toBe(false);
      const row = demoWorld(repo).files.find((file) => file.path === target.path)!;
      expect(row.staged).toBe(null);
      expect(row.unstaged).toBe('modified');
    } finally {
      demoWorld(repo).unstagedFromCommit.delete(`${tip}\0${target.path}`);
      if (!existed) {
        demoWorld(repo).files = demoWorld(repo).files.filter((file) => file.path !== target.path);
      }
    }
    // Restored: the fixture is back to its seeded shape for the next reader.
    expect(demoCommitFiles(tip, repo)).toHaveLength(before.length);
  });

  it('covers the rewrite in the engine suite', () => {
    const suite = read('apps/desktop/src-tauri/tests/git_engine.rs');
    expect(suite).toContain('fn unstage_file_takes_one_path_out_of_the_tip');
    expect(suite).toContain('fn unstage_file_refuses_the_root_commit');
    expect(suite).toContain('row.unstaged.as_deref(), Some("modified")');
  });

  it('drops the cached file list for the rewritten oid', () => {
    expect(read('apps/desktop/src/core/commitFilesCache.ts')).toContain('invalidate(');
    expect(read('apps/desktop/src/core/ipc.ts')).toContain(
      'commitFilesCache.invalidate(path, oid)',
    );
  });
});
