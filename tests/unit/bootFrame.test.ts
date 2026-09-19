import { describe, expect, it } from 'bun:test';
import type { CommitInfo, RecentRepository, RepositoryInfo } from '@angkorgit/core';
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

function info(): RepositoryInfo {
  return {
    path,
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

function stamp(dirty: boolean | null) {
  window.__ANGKOR_BOOT__ = {
    path,
    recents: [recent()],
    info: info(),
    tip: tip(),
    dirty,
  };
}

describe('hydrateTipFrame', () => {
  const previousTabs = useUi.getState().repoTabs;
  const restore = () => {
    window.__ANGKOR_BOOT__ = null;
    useUi.setState({ repoTabs: previousTabs });
    useRepo.getState().close();
    useGraph.setState({ commits: [], lastPath: null, selectedOid: null });
  };

  it('seeds one HEAD row and a WIP selection when the stamp says dirty', () => {
    useUi.setState({ repoTabs: [path] });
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

  it('does not invent a WIP row when dirty is unknown', () => {
    useUi.setState({ repoTabs: [path] });
    stamp(null);
    try {
      expect(hydrateTipFrame()).toBe('tip');
      expect(useRepo.getState().provisionalDirty).toBe(false);
      expect(useGraph.getState().selectedOid).toBe(oid);
    } finally {
      restore();
    }
  });

  it('stays empty when the persisted tabs would not open that repository', () => {
    useUi.setState({ repoTabs: [] });
    stamp(false);
    try {
      expect(hydrateTipFrame()).toBe('empty');
      expect(useRepo.getState().repo).toBeNull();
    } finally {
      restore();
    }
  });
});
