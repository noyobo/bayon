import type {
  BranchInfo,
  RecentRepository,
  RemoteInfo,
  RepositoryInfo,
  StashInfo,
  StatusSummary,
  SubmoduleInfo,
  TagInfo,
  WorktreeInfo,
} from '@angkorgit/core';
import { create } from 'zustand';
import { ipc } from '@/core/ipc';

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
  profileId: string | null;
  lastFetchedAt: Record<string, number>;

  loadRecents: () => Promise<void>;
  open: (path: string, options?: { replacePath?: string }) => Promise<RepositoryInfo>;
  close: () => void;
  refresh: () => Promise<void>;
  refreshStatus: () => Promise<void>;
  setBusy: (label: string | null) => void;
  setProfileId: (profileId: string | null) => void;
  markFetched: (path: string, at?: number) => void;
}

let openSeq = 0;
let fullSeq = 0;
let statusSeq = 0;

export function startupRepositoryPath(
  recents: RecentRepository[],
  repoTabs: string[],
): string | null {
  return recents.find((recent) => repoTabs.includes(recent.path))?.path ?? null;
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
  profileId: null,
  lastFetchedAt: {},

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
      if (seq === openSeq) set({ opening: null });
      throw error;
    }
    if (seq !== openSeq) return repo;
    if (previousPath !== undefined && previousPath !== repo.path) {
      set({
        repo,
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
      });
    } else {
      set({ repo, profileId: null, opening: null, refreshing: true });
    }
    void ipc
      .configGet(repo.path, 'angkorgit.profile')
      .then((profileId) => {
        if (seq === openSeq && get().repo?.path === repo.path) set({ profileId });
      })
      .catch(() => undefined);
    void import('@/features/ui/store').then(({ useUi }) => {
      if (options?.replacePath) {
        useUi.getState().replaceRepoTab(options.replacePath, repo.path);
      } else {
        useUi.getState().addRepoTab(repo.path);
      }
      useUi.getState().markWorktreeTab(repo.path, repo.isWorktree);
    });
    try {
      await get().refresh();
    } finally {
      if (seq === openSeq) set({ refreshing: false });
    }
    void get().loadRecents();
    return repo;
  },

  close: () =>
    set({
      repo: null,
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
      opening: null,
      refreshing: false,
      profileId: null,
    }),

  refresh: async () => {
    const { repo } = get();
    if (!repo) return;
    const path = repo.path;
    const seq = ++fullSeq;
    const statusEpoch = ++statusSeq;
    const [
      info,
      status,
      branches,
      tags,
      stashes,
      remotes,
      submodules,
      conflicts,
      worktrees,
      unpushedOids,
    ] = await Promise.all([
      ipc.repoInfo(path),
      ipc.status(path),
      ipc.branches(path),
      ipc.tags(path),
      ipc.stashes(path),
      ipc.remotes(path),
      ipc.submodules(path),
      ipc.conflicts(path),
      ipc.worktrees(path).catch(() => [] as WorktreeInfo[]),
      ipc.unpushedOids(path).catch(() => [] as string[]),
    ]);
    if (get().repo?.path !== path || seq !== fullSeq) return;
    if (statusEpoch === statusSeq) {
      set((state) => ({
        repo: info,
        status,
        branches,
        tags,
        stashes,
        remotes,
        submodules,
        worktrees,
        conflicts,
        unpushedOids,
        statusVersion: state.statusVersion + 1,
      }));
    } else {
      set({ repo: info, branches, tags, stashes, remotes, submodules, worktrees, unpushedOids });
    }
    // Network: don't block refresh. Offline / auth failure → empty list.
    const remote = remotes[0]?.name ?? 'origin';
    void ipc.unpushedTags(path, remote).then(
      (unpushedTags) => {
        if (get().repo?.path !== path || seq !== fullSeq) return;
        set({ unpushedTags });
      },
      () => {
        if (get().repo?.path !== path || seq !== fullSeq) return;
        set({ unpushedTags: [] });
      },
    );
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
  },

  setBusy: (busy) => set({ busy }),
  setProfileId: (profileId) => set({ profileId }),
  markFetched: (path, at = Date.now() / 1000) =>
    set((state) => ({ lastFetchedAt: { ...state.lastFetchedAt, [path]: at } })),
}));
