import { beforeEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CommitInfo, RecentRepository, RepositoryInfo } from '@bayon/core';
import { hydrateTipFrame } from '../../apps/desktop/src/app/bootFrame';
import { useGraph } from '../../apps/desktop/src/features/graph/store';
import { useRepo } from '../../apps/desktop/src/features/repository/store';
import { useUi } from '../../apps/desktop/src/features/ui/store';

const path = '/repos/demo';
const oid = 'a'.repeat(40);

function tip(): CommitInfo {
  const who = { name: 'Ada', email: 'ada@example.com', time: 0 };
  return {
    oid,
    shortOid: 'aaaaaaaa',
    summary: 'tip',
    body: '',
    author: who,
    committer: who,
    parents: [],
    refs: [],
    isHead: true,
  };
}

function info(repoPath = path): RepositoryInfo {
  return {
    path: repoPath,
    name: 'demo',
    headBranch: 'main',
    headOid: oid,
    isDetached: false,
    isBare: false,
    state: 'clean',
    isWorktree: false,
    mainPath: null,
  };
}

function recent(): RecentRepository {
  return { path, name: 'demo', lastOpenedAt: 1 };
}

function stamp(
  dirty: boolean | null,
  opts?: { infoPath?: string; tip?: CommitInfo | null; tabs?: string[] },
) {
  window.__BAYON_BOOT__ = {
    path,
    recents: [recent()],
    info: info(opts?.infoPath ?? path),
    tip: opts?.tip === undefined ? tip() : opts.tip,
    dirty,
    tabs: opts?.tabs,
  };
}

describe('hydrateTipFrame', () => {
  const { repoTabs, previewSurface } = useUi.getState();
  beforeEach(() => {
    // Cold start has no repository or file status from an earlier session.
    useRepo.getState().close();
  });
  const restore = () => {
    window.__BAYON_BOOT__ = null;
    useUi.setState({ repoTabs, previewSurface });
    useRepo.getState().close();
    useGraph.setState({ commits: [], lastPath: null, selectedOid: null });
  };

  it('seeds one HEAD row and a WIP selection when the stamp says dirty', () => {
    stamp(true);
    try {
      expect(hydrateTipFrame()).toBe('tip');
      expect(useRepo.getState().provisionalDirty).toBe(true);
      expect(useRepo.getState().status).toBeNull();
      expect(useGraph.getState().commits).toHaveLength(1);
      expect(useGraph.getState().commits[0]?.oid).toBe(oid);
      expect(useGraph.getState().selectedOid).toBeNull();
      // Strict double-invoke must not stack a second tip.
      expect(hydrateTipFrame()).toBe('tip');
      expect(useGraph.getState().commits).toHaveLength(1);
    } finally {
      restore();
    }
  });

  it('selects WIP when dirty is unknown without inventing FileStatus', () => {
    stamp(null);
    try {
      expect(hydrateTipFrame()).toBe('tip');
      expect(useRepo.getState().provisionalDirty).toBe(true);
      expect(useRepo.getState().status).toBeNull();
      expect(useGraph.getState().selectedOid).toBeNull();
      expect(useGraph.getState().commits).toHaveLength(1);
    } finally {
      restore();
    }
  });

  it('stays on the working copy when the stamp says clean and Changes is showing', () => {
    useUi.setState({ previewSurface: 'changes' });
    stamp(false);
    try {
      expect(hydrateTipFrame()).toBe('tip');
      expect(useRepo.getState().provisionalDirty).toBe(false);
      expect(useGraph.getState().commits[0]?.oid).toBe(oid);
      expect(useGraph.getState().selectedOid).toBeNull();
    } finally {
      restore();
    }
  });

  it('seeds zustand tabs from the stamp list Rust used', () => {
    useUi.setState({ repoTabs: [] });
    stamp(false, { tabs: [path, '/repos/other'] });
    try {
      expect(hydrateTipFrame()).toBe('tip');
      expect(useUi.getState().repoTabs).toEqual([path, '/repos/other']);
    } finally {
      restore();
    }
  });

  it('trusts the stamp path even when zustand tabs would not reopen that repo', () => {
    useUi.setState({ repoTabs: [] });
    stamp(false);
    try {
      expect(hydrateTipFrame()).toBe('tip');
      expect(useRepo.getState().repo?.path).toBe(path);
    } finally {
      restore();
    }
  });

  it('stays empty when the stamp has no tip', () => {
    stamp(false, { tip: null });
    try {
      expect(hydrateTipFrame()).toBe('empty');
      expect(useRepo.getState().repo).toBeNull();
    } finally {
      restore();
    }
  });

  it('stays empty when info.path disagrees with boot.path', () => {
    stamp(false, { infoPath: '/repos/other' });
    try {
      expect(hydrateTipFrame()).toBe('empty');
      expect(useRepo.getState().repo).toBeNull();
    } finally {
      restore();
    }
  });

  it('does not re-check startupRepositoryPath against tabs', () => {
    const src = readFileSync(
      join(import.meta.dir, '../../apps/desktop/src/app/bootFrame.ts'),
      'utf8',
    );
    expect(src).not.toContain('startupRepositoryPath');
  });
});
