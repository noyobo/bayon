import { parseRemote } from '../forge/remote';
import type { RemoteInfo } from './types';

export type RemoteUrlProtocol = 'https' | 'http' | 'ssh' | 'git' | 'file';

/** Detect a git remote protocol. Empty is null; anything else must parse. */
export function remoteUrlProtocol(url: string): RemoteUrlProtocol | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const scheme = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (scheme) {
    const name = scheme[1].toLowerCase();
    if (name === 'https' || name === 'http' || name === 'ssh') {
      return parseRemote(trimmed) ? name : null;
    }
    if (name === 'git' && /^git:\/\/[^\s/]+\/\S+/i.test(trimmed)) return 'git';
    if (name === 'file' && trimmed.length > 'file://'.length) return 'file';
    return null;
  }
  return parseRemote(trimmed) && /^[^\s@/]+@[^\s:]+:\S+$/.test(trimmed) ? 'ssh' : null;
}

export interface RemoteDraft {
  key: string;
  savedName: string | null;
  name: string;
  url: string;
}

export type RemoteEditOp =
  | { kind: 'remove'; name: string }
  | { kind: 'edit'; from: string; name: string; url: string }
  | { kind: 'add'; name: string; url: string };

export type RemoteEditPlan = { ok: true; ops: RemoteEditOp[] } | { ok: false; error: string };

export function draftsFromRemotes(remotes: RemoteInfo[]): RemoteDraft[] {
  if (remotes.length === 0) {
    return [{ key: 'new-0', savedName: null, name: 'origin', url: '' }];
  }
  return remotes.map((remote) => ({
    key: `saved-${remote.name}`,
    savedName: remote.name,
    name: remote.name,
    url: remote.url,
  }));
}

export function emptyRemoteDraft(key: string): RemoteDraft {
  return { key, savedName: null, name: '', url: '' };
}

export function planRemoteEdits(remotes: RemoteInfo[], drafts: RemoteDraft[]): RemoteEditPlan {
  const filled: { draft: RemoteDraft; name: string; url: string }[] = [];
  for (const draft of drafts) {
    const name = draft.name.trim();
    const url = draft.url.trim();
    if (!name && !url) continue;
    // A repo with no remotes opens on one seeded `origin` row. Until a URL is typed
    // there is nothing to save, so Save is a no-op rather than a complaint.
    if (!url && remotes.length === 0 && drafts.length === 1) continue;
    if (!name || !url) {
      return { ok: false, error: 'Each remote needs a name and a URL' };
    }
    if (!remoteUrlProtocol(url)) {
      return {
        ok: false,
        error: 'URL needs a protocol (https://, ssh://, or git@host:path)',
      };
    }
    filled.push({ draft, name, url });
  }

  const original = new Map(remotes.map((remote) => [remote.name, remote.url]));
  const keptSaved = new Set(
    filled.map((row) => row.draft.savedName).filter((name): name is string => name != null),
  );
  const removed = new Set(
    remotes.filter((remote) => !keptSaved.has(remote.name)).map((remote) => remote.name),
  );

  // Renaming onto a remote that stays names the one in the way; the generic
  // uniqueness message below cannot, so this runs first.
  for (const { draft, name } of filled) {
    if (draft.savedName == null || draft.savedName === name) continue;
    const taken = remotes.some(
      (remote) =>
        remote.name === name && !removed.has(remote.name) && remote.name !== draft.savedName,
    );
    if (taken) {
      return { ok: false, error: `Remote "${name}" already exists` };
    }
  }

  const names = filled.map((row) => row.name);
  if (new Set(names).size !== names.length) {
    return { ok: false, error: 'Remote names must be unique' };
  }

  const ops: RemoteEditOp[] = [];
  for (const name of removed) {
    ops.push({ kind: 'remove', name });
  }

  for (const { draft, name, url } of filled) {
    if (draft.savedName == null) {
      ops.push({ kind: 'add', name, url });
      continue;
    }
    if (draft.savedName !== name || original.get(draft.savedName) !== url) {
      ops.push({ kind: 'edit', from: draft.savedName, name, url });
    }
  }

  return { ok: true, ops };
}
