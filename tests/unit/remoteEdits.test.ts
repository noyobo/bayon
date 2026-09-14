import {
  draftsFromRemotes,
  emptyRemoteDraft,
  planRemoteEdits,
  remoteUrlProtocol,
} from '@angkorgit/core';
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const origin = { name: 'origin', url: 'git@github.com:demo/repo.git' };
const upstream = { name: 'upstream', url: 'https://github.com/org/repo.git' };

describe('planRemoteEdits', () => {
  it('starts an empty repo with origin and no ops until a URL is set', () => {
    const drafts = draftsFromRemotes([]);
    expect(drafts).toEqual([{ key: 'new-0', savedName: null, name: 'origin', url: '' }]);
    expect(planRemoteEdits([], drafts)).toEqual({ ok: true, ops: [] });
  });

  it('adds, edits, and removes in one save', () => {
    const plan = planRemoteEdits(
      [origin, upstream],
      [
        { key: 'saved-origin', savedName: 'origin', name: 'github', url: origin.url },
        { key: 'new-1', savedName: null, name: 'mirror', url: 'git@gitlab.com:demo/repo.git' },
      ],
    );
    expect(plan).toEqual({
      ok: true,
      ops: [
        { kind: 'remove', name: 'upstream' },
        { kind: 'edit', from: 'origin', name: 'github', url: origin.url },
        { kind: 'add', name: 'mirror', url: 'git@gitlab.com:demo/repo.git' },
      ],
    });
  });

  it('rejects a half-filled row and a duplicate name', () => {
    expect(
      planRemoteEdits(
        [origin],
        [
          { key: 'saved-origin', savedName: 'origin', name: 'origin', url: origin.url },
          { key: 'new-1', savedName: null, name: 'upstream', url: '' },
        ],
      ),
    ).toEqual({ ok: false, error: 'Each remote needs a name and a URL' });
    expect(
      planRemoteEdits(
        [origin],
        [
          { key: 'saved-origin', savedName: 'origin', name: 'origin', url: origin.url },
          emptyRemoteDraft('new-1'),
          { key: 'new-2', savedName: null, name: 'origin', url: upstream.url },
        ],
      ),
    ).toEqual({ ok: false, error: 'Remote names must be unique' });
  });

  it('rejects a URL without a git protocol', () => {
    expect(
      planRemoteEdits(
        [],
        [{ key: 'new-0', savedName: null, name: 'origin', url: 'github.com/user/repo.git' }],
      ),
    ).toEqual({
      ok: false,
      error: 'URL needs a protocol (https://, ssh://, or git@host:path)',
    });
  });

  it('rejects a rename onto a remote that stays', () => {
    expect(
      planRemoteEdits(
        [origin, upstream],
        [
          { key: 'saved-origin', savedName: 'origin', name: 'upstream', url: origin.url },
          { key: 'saved-upstream', savedName: 'upstream', name: 'upstream', url: upstream.url },
        ],
      ),
    ).toEqual({ ok: false, error: 'Remote "upstream" already exists' });
  });
});

describe('remoteUrlProtocol', () => {
  it('detects https, ssh, scp, and git', () => {
    expect(remoteUrlProtocol('https://github.com/user/repo.git')).toBe('https');
    expect(remoteUrlProtocol('http://git.lan/repo.git')).toBe('http');
    expect(remoteUrlProtocol('ssh://git@github.com/user/repo.git')).toBe('ssh');
    expect(remoteUrlProtocol('git@github.com:user/repo.git')).toBe('ssh');
    expect(remoteUrlProtocol('git://github.com/user/repo.git')).toBe('git');
    expect(remoteUrlProtocol('file:///tmp/repo.git')).toBe('file');
  });

  it('rejects a missing or unknown protocol', () => {
    expect(remoteUrlProtocol('')).toBeNull();
    expect(remoteUrlProtocol('github.com/user/repo.git')).toBeNull();
    expect(remoteUrlProtocol('git@github.com/user/repo.git')).toBeNull();
    expect(remoteUrlProtocol('ftp://git.example.com/repo.git')).toBeNull();
  });
});

describe('Edit remotes panel', () => {
  it('is opened from the command palette and the remotes section', () => {
    const root = join(import.meta.dir, '../..');
    const palette = readFileSync(
      join(root, 'apps/desktop/src/components/CommandPalette.tsx'),
      'utf8',
    );
    const sidebar = readFileSync(
      join(root, 'apps/desktop/src/features/sidebar/Sidebar.tsx'),
      'utf8',
    );
    const dialogs = readFileSync(
      join(root, 'apps/desktop/src/features/repository/RepoDialogs.tsx'),
      'utf8',
    );
    expect(palette).toContain('label="Edit remotes…"');
    expect(palette).toContain("openDialog('editRemotes')");
    expect(sidebar).toContain("openDialog('editRemotes')");
    expect(sidebar).toContain('aria-label="Edit remotes"');
    expect(dialogs).toContain('aria-label={`Remote name ${index + 1}`}');
    expect(dialogs).toContain('aria-label={`Remote URL ${index + 1}`}');
    expect(dialogs).toContain('aria-label={`Remove remote row ${index + 1}`}');
    expect(dialogs).toContain('aria-invalid={invalid || undefined}');
    expect(dialogs).toContain('remoteUrlProtocol');
  });
});
