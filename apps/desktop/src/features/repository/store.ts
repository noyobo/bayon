import {
  type BranchInfo,
  type PullPreview,
  pickRemote,
  type RecentRepository,
  type RemoteInfo,
  type RepositoryInfo,
  type StashInfo,
  type StatusSummary,
  type SubmoduleInfo,
  type TagInfo,
  type WorktreeInfo,
} from '@bayon/core';
import { create } from 'zustand';
import { ipc } from '@/core/ipc';
import { networkOperationLabel } from './networkOperation';
import { attachRepoTab, rehomeAfterProvisional, rescopeGraphIfCurrent } from './repoSession';

interface RepoState {
  repo: RepositoryInfo | null;
  status: StatusSummary | null;
  branches: BranchInfo[];
  tags: TagInfo[];
  stashes: StashInfo[];
  statusVersion: number;
  remotes: RemoteInfo[];
  submodules: SubmoduleInfo[];
  worktrees: WorktreeInfo[];
  conflicts: string[];
  /** HEAD commits not on upstream tip — Desktop `localCommitSHAs`. */
  unpushedOids: string[];
  /** Local tag names missing or different on the default remote (ls-remote). */
  unpushedTags: string[];
  recents: RecentRepository[];
  busy: string | null;
  opening: string | null;
  refreshing: boolean;
  /** True while the on-screen repo/graph still came from the boot stamp, not `refresh`. */
  provisional: boolean;
  /** Boot stamp said the worktree was dirty, before `status.files` exists. Never a fake file list. */
  provisionalDirty: boolean;
  profileId: string | null;
  lastFetchedAt: Record<string, number>;
  /** Remotes that failed on the last multi-remote fetch for the open repo. */
  fetchFailures: string[];
  /** Dry-run preview of the default pull: conflicts and local edits in the way. */
  pullPreview: PullPreview | null;

  loadRecents: () => Promise<void>;
  open: (path: string, options?: { replacePath?: string }) => Promise<RepositoryInfo>;
  close: () => void;
  /** `'head'` resolves once HEAD/status are in; ref lists still land on their own. */
  refresh: (priority?: 'head') => Promise<void>;
  refreshStatus: () => Promise<void>;
  loadPullPreview: () => Promise<void>;
  setBusy: (label: string | null) => void;
  setProfileId: (profileId: string | null) => void;
  markFetched: (path: string, at?: number) => void;
  setFetchFailures: (names: string[]) => void;
}

let openSeq = 0;
let fullSeq = 0;
let statusSeq = 0;
let previewSeq = 0;

export function startupRepositoryPath(
  recents: RecentRepository[],
  repoTabs: string[],
): string | null {
  return recents.find((recent) => repoTabs.includes(recent.path))?.path ?? null;
}

/** WIP row: real status, or the boot stamp's dirty bit until status lands. */
export function showsWip(state: {
  status: StatusSummary | null;
  provisionalDirty: boolean;
}): boolean {
  return (state.status?.files.length ?? 0) > 0 || state.provisionalDirty;
}

export const useRepo = create<RepoState>((set, get) => ({
  repo: null,
  status: null,
  branches: [],
  tags: [],
  stashes: [],
  statusVersion: 0,
  remotes: [],
  submodules: [],
  worktrees: [],
  conflicts: [],
  unpushedOids: [],
  unpushedTags: [],
  recents: [],
  busy: null,
  opening: null,
  refreshing: false,
  provisional: false,
  provisionalDirty: false,
  profileId: null,
  lastFetchedAt: {},
  fetchFailures: [],
  pullPreview: null,

  loadRecents: async () => {
    const recents = await ipc.recentRepositories();
    set({ recents });
  },

  open: async (path, options) => {
    const seq = ++openSeq;
    const previousPath = get().repo?.path;
    set({ opening: path });
    let repo: RepositoryInfo;
    try {
      repo = await ipc.openRepository(path);
    } catch (error) {
      if (seq === openSeq) {
        // A failed open must not leave the boot tip on screen as if it were the repo.
        if (get().provisional) {
          set({ opening: null, provisional: false, provisionalDirty: false, repo: null });
        } else {
          set({ opening: null });
        }
      }
      throw error;
    }
    if (seq !== openSeq) return repo;
    const busy =
      networkOperationLabel(repo.path) ?? (previousPath === repo.path ? get().busy : null);
    if (previousPath !== undefined && previousPath !== repo.path) {
      set({
        repo,
        busy,
        profileId: null,
        opening: null,
        refreshing: true,
        status: null,
        branches: [],
        tags: [],
        stashes: [],
        remotes: [],
        submodules: [],
        worktrees: [],
        conflicts: [],
        unpushedOids: [],
        unpushedTags: [],
        fetchFailures: [],
        pullPreview: null,
        provisional: false,
        provisionalDirty: false,
      });
    } else {
      set({
        repo,
        busy,
        profileId: null,
        opening: null,
        refreshing: true,
        fetchFailures: [],
        pullPreview: null,
      });
    }
    // Splits the boot timeline: git cost is behind this mark, React mount is ahead of it.
    performance.mark('repo-head');
    void ipc
      .configGet(repo.path, 'angkorgit.profile')
      .then((profileId) => {
        if (seq === openSeq && get().repo?.path === repo.path) set({ profileId });
      })
      .catch(() => undefined);
    void import('@/features/ui/store').then(({ useUi }) => {
      attachRepoTab(repo.path, repo.isWorktree, options, useUi.getState());
    });
    try {
      // Opening is done when HEAD and the working copy are in; ref lists fill in after.
      await get().refresh('head');
    } finally {
      if (seq === openSeq) set({ refreshing: false });
    }
    void get().loadRecents();
    return repo;
  },

  close: () =>
    set({
      repo: null,
      busy: null,
      status: null,
      branches: [],
      tags: [],
      stashes: [],
      remotes: [],
      submodules: [],
      worktrees: [],
      conflicts: [],
      unpushedOids: [],
      unpushedTags: [],
      fetchFailures: [],
      pullPreview: null,
      opening: null,
      refreshing: false,
      profileId: null,
      provisional: false,
      provisionalDirty: false,
    }),

  refresh: async (priority) => {
    const { repo } = get();
    if (!repo) return;
    const path = repo.path;
    const seq = ++fullSeq;
    const statusEpoch = ++statusSeq;
    const current = () => get().repo?.path === path && seq === fullSeq;

    // Second tier: the ref lists behind menus and chips. They start now but must not
    // hold up the first paint — Working Copy and Graph need HEAD, not every tag.
    const refLists = (async () => {
      // `unpushedOids` only decorates graph rows and the push count, and it costs a
      // revwalk against the upstream — it rides with the ref lists, not with HEAD.
      const [branches, tags, stashes, remotes, submodules, worktrees, unpushedOids] =
        await Promise.all([
          ipc.branches(path),
          ipc.tags(path),
          ipc.stashes(path),
          ipc.remotes(path),
          ipc.submodules(path),
          ipc.worktrees(path).catch(() => [] as WorktreeInfo[]),
          ipc.unpushedOids(path).catch(() => [] as string[]),
        ]);
      if (!current()) return;
      set({ branches, tags, stashes, remotes, submodules, worktrees, unpushedOids });
      void get().loadPullPreview();
      // The Graph's `auto` scope needs the branch list (upstream + base) that just landed.
      void import('@/features/graph/store').then(({ useGraph }) => {
        rescopeGraphIfCurrent(path, current, (p) => useGraph.getState().rescopeIfStale(p));
      });
      // Network: offline / auth failure → empty list.
      const head = branches.find((item) => !item.isRemote && item.isHead);
      const remote = pickRemote(remotes, head?.upstream)?.name ?? 'origin';
      await ipc.unpushedTags(path, remote).then(
        (unpushedTags) => {
          if (current()) set({ unpushedTags });
        },
        () => {
          if (current()) set({ unpushedTags: [] });
        },
      );
    })();

    // First tier: everything the visible panes render from. On open, `repo` is already
    // the info `repo_open` just produced — re-reading it is a duplicate revwalk.
    const [info, status, conflicts] = await Promise.all([
      priority === 'head' ? Promise.resolve(repo) : ipc.repoInfo(path),
      ipc.status(path),
      ipc.conflicts(path),
    ]);
    // Tip Frame always seeds HEAD (stamp dirty is null). First real status decides
    // home: Working Copy when dirty, else HEAD — cold-start only (`provisional`).
    const wasProvisional = get().provisional;
    if (current()) {
      if (statusEpoch === statusSeq) {
        set((state) => ({
          repo: info,
          status,
          conflicts,
          provisional: false,
          provisionalDirty: false,
          statusVersion: state.statusVersion + 1,
        }));
        if (wasProvisional) {
          void import('@/features/graph/store').then(({ useGraph }) => {
            if (!current()) return;
            rehomeAfterProvisional(info, useGraph.getState());
          });
        }
      } else {
        set({ repo: info, provisional: false, provisionalDirty: false });
      }
    }
    if (priority === 'head') void refLists.catch(() => undefined);
    else await refLists;
  },

  refreshStatus: async () => {
    const { repo } = get();
    if (!repo) return;
    const path = repo.path;
    const statusEpoch = ++statusSeq;
    const [status, conflicts, unpushedOids] = await Promise.all([
      ipc.status(path),
      ipc.conflicts(path),
      ipc.unpushedOids(path).catch(() => [] as string[]),
    ]);
    if (get().repo?.path !== path || statusEpoch !== statusSeq) return;
    set((state) => ({ status, conflicts, unpushedOids, statusVersion: state.statusVersion + 1 }));
    void get().loadPullPreview();
  },

  loadPullPreview: async () => {
    const { repo, remotes, branches } = get();
    if (!repo) return;
    const path = repo.path;
    const headUpstream = branches.find((b) => !b.isRemote && b.isHead)?.upstream ?? null;
    const remote = pickRemote(remotes, headUpstream)?.name;
    const seq = ++previewSeq;
    if (!remote) {
      set({ pullPreview: null });
      return;
    }
    const pullPreview = await ipc.pullPreview(path, remote).catch(() => null);
    if (get().repo?.path !== path || seq !== previewSeq) return;
    set({ pullPreview });
  },

  setBusy: (busy) => set({ busy }),
  setProfileId: (profileId) => set({ profileId }),
  markFetched: (path, at = Date.now() / 1000) =>
    set((state) => ({ lastFetchedAt: { ...state.lastFetchedAt, [path]: at } })),
  setFetchFailures: (fetchFailures) => set({ fetchFailures }),
}));
