import type { CommitInfo, GraphScope, HistoryPage, HistoryPosition } from '@bayon/core';
import { GraphLayout, type GraphRow, graphScopeRefs, isSideLaneOid } from '@bayon/core';
import { create } from 'zustand';
import { ipc } from '@/core/ipc';
import { showsWip, useRepo } from '@/features/repository/store';
import { createFileViewFollower, type FileViewFollowMode } from '@/features/ui/fileViewFollow';
import {
  type InspectorSubject,
  sameSubject,
  showsWorkingCopy,
  subjectForSelection,
} from '@/features/ui/inspectorSubject';
import { useUi } from '@/features/ui/store';
import { graphHasWipRow } from '@/features/ui/workspaceNavigation';

const PAGE_SIZE = 200;

export const AUTO_SCOPE: GraphScope = { kind: 'auto' };

/** Layout and dirt, the inputs that decide what an empty selection means. */
function subjectPlace() {
  const ui = useUi.getState();
  return {
    layout: ui.workspaceLayout,
    surface: ui.previewSurface,
    dirty: showsWip(useRepo.getState()),
  };
}

const isStashOid = (oid: string) => useRepo.getState().stashes.some((s) => s.oid === oid);

/**
 * Side-lane commits (not on HEAD's line) open MultiDiff; the current branch
 * keeps the existing Inspector → single-file Diff flow.
 */
function syncMultiDiffForSelection(
  get: () => {
    commits: CommitInfo[];
    rows: readonly GraphRow[];
  },
  oid: string | null,
) {
  const ui = useUi.getState();
  if (!oid) {
    ui.closeMultiDiff();
    return;
  }
  const { commits, rows } = get();
  const commit = commits.find((c) => c.oid === oid);
  if (!commit || commit.refs.some((r) => r.kind === 'stash')) {
    ui.closeMultiDiff();
    return;
  }
  const headOid = commits.find((c) => c.isHead)?.oid;
  if (!isSideLaneOid(oid, rows, headOid)) {
    ui.closeMultiDiff();
    return;
  }
  ui.openMultiDiff({
    oid,
    label: commit.summary || commit.shortOid || oid.slice(0, 7),
  });
}

export interface FindQuery {
  text: string;
  author: string;
}

export interface FindState extends FindQuery {
  matches: HistoryPosition[];
  truncated: boolean;
  active: number;
  loading: boolean;
}

interface GraphState {
  commits: CommitInfo[];
  rows: readonly GraphRow[];
  maxLane: number;
  hasMore: boolean;
  /** Exact history length when the backend provides it; otherwise null. */
  total: number | null;
  loading: boolean;
  error: string | null;
  /** Which refs the walk starts from. Defaults to `auto` (Cursor's current + upstream + base). */
  scope: GraphScope;
  find: FindState | null;
  locatedOid: string | null;
  selectedOid: string | null;
  /** Inspector / Diff subject. Trails `selectedOid` on keyboard idle; click and → flush now. */
  inspectorSubject: InspectorSubject;
  selectedOids: string[];
  layout: GraphLayout;
  lastPath: string | null;
  pendingScrollIndex: number | null;

  reload: (path: string) => Promise<void>;
  loadMore: (path: string) => Promise<void>;
  /** Reload when the scope now resolves to other refs — the branch list lands after the walk. */
  rescopeIfStale: (path: string) => void;
  setScope: (path: string, scope: GraphScope) => void;
  retargetBranchFilter: (from: string, to: string) => void;
  setFind: (path: string, query: FindQuery) => Promise<string | null>;
  goToMatch: (path: string, index: number) => Promise<string | null>;
  stepFind: (path: string, direction: 1 | -1) => Promise<string | null>;
  revealCommit: (path: string, oid: string) => Promise<boolean>;
  select: (oid: string | null, mode?: FileViewFollowMode) => void;
  /**
   * Sole Graph selection write: highlight + MultiDiff sync + inspector trail.
   * Prefer this (or `select`) over `setState({ selectedOid })`.
   */
  setSelection: (
    selectedOid: string | null,
    selectedOids: string[],
    mode?: FileViewFollowMode,
  ) => void;
  /** Tip of the list: WIP when dirty, otherwise the first commit. Scrolls to top. */
  selectHome: () => void;
  flushInspector: () => void;
  toggleSelect: (oid: string) => void;
  rangeSelect: (oid: string) => void;
  clearPendingScroll: () => void;
}

let requestSeq = 0;
let findSeq = 0;
/** Refs the loaded rows came from, so a refresh keeps its pages but a new scope resets them. */
let loadedRefsKey: string | null = null;
const inspectorFollow = createFileViewFollower();

const refsKey = (refs: readonly string[]) => refs.join('\n');

const savedScope = (path: string): GraphScope => useUi.getState().graphScopes[path] ?? AUTO_SCOPE;

const errorText = (error: unknown) =>
  (error as { message?: string } | undefined)?.message ?? String(error);

/** Walk tips for the current scope. `all` sends `[]`, which the engine reads as every ref. */
function historyRefs(scope: GraphScope): string[] {
  const { repo, branches } = useRepo.getState();
  return graphScopeRefs(scope, repo, branches);
}

const sameQuery = (a: FindQuery | null, b: FindQuery) =>
  a !== null && a.text === b.text && a.author === b.author;

export const useGraph = create<GraphState>((set, get) => {
  const appendPage = (page: HistoryPage, layout: GraphLayout) => {
    const { commits } = get();
    layout.add(page.commits);
    set({
      commits: [...commits, ...page.commits],
      rows: [...layout.getRows()],
      maxLane: layout.maxLane,
      hasMore: page.hasMore,
      total: page.total,
      loading: false,
      error: null,
    });
  };

  const fetchMore = async (path: string, limit: number): Promise<boolean> => {
    const { commits, scope, layout } = get();
    const seq = ++requestSeq;
    set({ loading: true });
    try {
      const page = await ipc.history(path, {
        skip: commits.length,
        limit,
        refs: historyRefs(scope),
      });
      if (seq !== requestSeq || get().lastPath !== path || get().layout !== layout) return false;
      appendPage(page, layout);
      return true;
    } catch (error) {
      if (seq === requestSeq) set({ loading: false, error: errorText(error) });
      return false;
    }
  };

  const ensureLoaded = async (path: string, index: number): Promise<boolean> => {
    const loaded = get().commits.length;
    if (!get().hasMore || loaded > index) return true;
    return fetchMore(path, index - loaded + PAGE_SIZE);
  };

  const applyScope = async (path: string, scope: GraphScope): Promise<void> => {
    useUi.getState().setGraphScope(path, scope);
    set({ scope });
    await get().reload(path);
    const find = get().find;
    if (find && get().lastPath === path)
      await get().setFind(path, { text: find.text, author: find.author });
  };

  return {
    commits: [],
    rows: [],
    maxLane: 0,
    hasMore: true,
    total: null,
    loading: false,
    error: null,
    scope: AUTO_SCOPE,
    find: null,
    locatedOid: null,
    selectedOid: null,
    inspectorSubject: { kind: 'none' },
    selectedOids: [],
    layout: new GraphLayout(),
    lastPath: null,
    pendingScrollIndex: null,

    reload: async (path: string) => {
      const samePath = get().lastPath === path;
      if (samePath) {
        const scope = get().scope;
        if (
          scope.kind === 'ref' &&
          !useRepo.getState().branches.some((b) => b.name === scope.name)
        ) {
          // The picked ref is gone (deleted branch) — fall back instead of erroring.
          set({ scope: AUTO_SCOPE });
          useUi.getState().setGraphScope(path, AUTO_SCOPE);
        }
      }
      if (!samePath) {
        findSeq += 1;
        inspectorFollow.dispose();
        useUi.setState({ previewHistoryOid: null });
        set({
          commits: [],
          rows: [],
          maxLane: 0,
          hasMore: true,
          total: null,
          error: null,
          selectedOid: null,
          inspectorSubject: { kind: 'none' },
          selectedOids: [],
          scope: savedScope(path),
          find: null,
          locatedOid: null,
          layout: new GraphLayout(),
          lastPath: path,
          pendingScrollIndex: null,
        });
      }
      const refs = historyRefs(get().scope);
      const keepLoaded = samePath && loadedRefsKey === refsKey(refs);
      const loadedCount = keepLoaded ? get().commits.length : 0;
      const seq = ++requestSeq;
      set({ loading: true });
      try {
        const page = await ipc.history(path, {
          skip: 0,
          limit: loadedCount > PAGE_SIZE ? Math.max(PAGE_SIZE, loadedCount) : PAGE_SIZE,
          refs,
        });
        if (seq !== requestSeq || get().lastPath !== path) return;
        loadedRefsKey = refsKey(refs);
        // Reserve lane 0 for HEAD only when it is on this page; otherwise the
        // held lane would render as a blank leftmost column.
        const layout = new GraphLayout(page.commits.find((c) => c.isHead)?.oid);
        layout.add(page.commits);
        set({
          commits: page.commits,
          rows: layout.getRows(),
          maxLane: layout.maxLane,
          hasMore: page.hasMore,
          total: page.total,
          layout,
          loading: false,
          error: null,
        });
        // Parked Preview History oid may have been rewritten away (amend / rebase).
        const parked = useUi.getState().previewHistoryOid;
        if (
          parked &&
          !page.commits.some((c) => c.oid === parked) &&
          !useRepo.getState().stashes.some((s) => s.oid === parked)
        ) {
          useUi.setState({ previewHistoryOid: null });
        }
        // Nothing selected and no working copy to stand in for it — land on a commit.
        if (get().selectedOid === null && !showsWorkingCopy(subjectPlace())) {
          // HEAD first: on a branch that is behind, row 0 belongs to another ref.
          const head = page.commits.find((c) => c.isHead) ?? page.commits[0];
          get().select(head?.oid ?? null);
        }
      } catch (error) {
        if (seq === requestSeq) set({ loading: false, error: errorText(error) });
      }
    },

    loadMore: async (path: string) => {
      const { hasMore, loading } = get();
      if (!hasMore || loading) return;
      await fetchMore(path, PAGE_SIZE);
    },

    rescopeIfStale: (path) => {
      if (get().lastPath !== path) return;
      if (refsKey(historyRefs(get().scope)) === loadedRefsKey) return;
      void get().reload(path);
    },

    retargetBranchFilter: (from, to) => {
      const scope = get().scope;
      if (!from || from === to || scope.kind !== 'ref' || scope.name !== from) return;
      const next: GraphScope = { kind: 'ref', name: to };
      set({ scope: next });
      const path = get().lastPath;
      if (path) useUi.getState().setGraphScope(path, next);
    },

    setScope: (path, scope) => {
      void applyScope(path, scope);
    },

    setFind: async (path, query) => {
      const text = query.text.trim();
      const author = query.author.trim();
      findSeq += 1;
      if (!text && !author) {
        set({ find: null, locatedOid: null });
        return null;
      }
      const seq = findSeq;
      const { scope } = get();
      const wanted = { text, author };
      set((s) => ({
        find: {
          ...wanted,
          matches: sameQuery(s.find, wanted) && s.find ? s.find.matches : [],
          truncated: sameQuery(s.find, wanted) && s.find ? s.find.truncated : false,
          active: sameQuery(s.find, wanted) && s.find ? s.find.active : 0,
          loading: true,
        },
      }));
      try {
        const result = await ipc.historySearch(path, {
          search: text,
          author: author || undefined,
          refs: historyRefs(scope),
        });
        if (seq !== findSeq || get().lastPath !== path) return null;
        set({
          find: {
            ...wanted,
            matches: result.matches,
            truncated: result.truncated,
            active: 0,
            loading: false,
          },
        });
        if (result.matches.length === 0) return null;
        return get().goToMatch(path, 0);
      } catch {
        if (seq === findSeq) set((s) => (s.find ? { find: { ...s.find, loading: false } } : {}));
        return null;
      }
    },

    goToMatch: async (path, index) => {
      const find = get().find;
      const target = find?.matches[index];
      if (!find || !target) return null;
      set({ find: { ...find, active: index } });
      const ok = await ensureLoaded(path, target.index);
      if (!ok || get().lastPath !== path) return null;
      const commits = get().commits;
      const at =
        commits[target.index]?.oid === target.oid
          ? target.index
          : commits.findIndex((c) => c.oid === target.oid);
      if (at === -1) return null;
      get().select(target.oid);
      set({ pendingScrollIndex: at, locatedOid: target.oid });
      return target.oid;
    },

    revealCommit: async (path, oid) => {
      let target = await ipc.historyPosition(path, oid, historyRefs(get().scope));
      if (!target && get().scope.kind !== 'all') {
        // Outside the scope (another branch, a stash) — widen instead of failing.
        await applyScope(path, { kind: 'all' });
        if (get().lastPath !== path) return false;
        target = await ipc.historyPosition(path, oid, []);
      }
      if (!target || get().lastPath !== path) return false;
      const ok = await ensureLoaded(path, target.index);
      if (!ok || get().lastPath !== path) return false;
      const commits = get().commits;
      const at =
        commits[target.index]?.oid === target.oid
          ? target.index
          : commits.findIndex((c) => c.oid === target.oid);
      if (at === -1) return false;
      get().select(target.oid);
      set({ pendingScrollIndex: at, locatedOid: target.oid });
      return true;
    },

    stepFind: async (path, direction) => {
      const find = get().find;
      if (!find || find.matches.length === 0) return null;
      return get().goToMatch(
        path,
        (find.active + direction + find.matches.length) % find.matches.length,
      );
    },

    setSelection: (selectedOid, selectedOids, mode = 'now') => {
      set({ selectedOid, selectedOids, locatedOid: null });
      syncMultiDiffForSelection(get, selectedOid);
      trailInspector(get, set, selectedOid, mode);
    },

    select: (oid, mode = 'now') => {
      set((s) => {
        const base = {
          selectedOid: oid,
          selectedOids: oid ? [oid] : ([] as string[]),
          locatedOid: null as string | null,
        };
        if (!oid || !s.find?.matches.length) return base;
        const active = s.find.matches.findIndex((m) => m.oid === oid);
        if (active < 0) return base;
        return {
          ...base,
          locatedOid: oid,
          find: { ...s.find, active },
        };
      });
      syncMultiDiffForSelection(get, oid);
      trailInspector(get, set, oid, mode);
    },

    selectHome: () => {
      const hasWip = graphHasWipRow(useUi.getState().workspaceLayout, showsWip(useRepo.getState()));
      get().select(hasWip ? null : (get().commits[0]?.oid ?? null));
      set({ pendingScrollIndex: 0 });
    },

    flushInspector: () => {
      trailInspector(get, set, get().selectedOid, 'now');
    },

    clearPendingScroll: () => set({ pendingScrollIndex: null }),

    toggleSelect: (oid) => {
      const s = get();
      const selectedOids = s.selectedOids.includes(oid)
        ? s.selectedOids.filter((o) => o !== oid)
        : [...s.selectedOids, oid];
      get().setSelection(oid, selectedOids, 'now');
    },

    rangeSelect: (oid) => {
      const s = get();
      const anchorIdx = s.selectedOid ? s.commits.findIndex((c) => c.oid === s.selectedOid) : -1;
      const clickedIdx = s.commits.findIndex((c) => c.oid === oid);
      if (clickedIdx < 0) return;
      if (anchorIdx < 0) {
        get().setSelection(oid, [oid], 'now');
        return;
      }
      const [lo, hi] = anchorIdx <= clickedIdx ? [anchorIdx, clickedIdx] : [clickedIdx, anchorIdx];
      get().setSelection(
        s.selectedOid,
        s.commits.slice(lo, hi + 1).map((c) => c.oid),
        'now',
      );
    },
  };
});

function trailInspector(
  get: () => { selectedOid: string | null; inspectorSubject: InspectorSubject },
  set: (partial: { inspectorSubject: InspectorSubject }) => void,
  oid: string | null,
  mode: FileViewFollowMode,
) {
  inspectorFollow.follow(() => {
    if (get().selectedOid !== oid) return;
    // Read the place inside the idle window: status may have landed since the key.
    const subject = subjectForSelection(oid, subjectPlace(), isStashOid);
    if (sameSubject(get().inspectorSubject, subject)) return;
    set({ inspectorSubject: subject });
  }, mode);
}

/** One real HEAD row, before `history_list` replaces it. Lane 0 is that commit. */
export function seedGraphTip(path: string, tip: CommitInfo): void {
  const layout = new GraphLayout(tip.oid);
  layout.add([tip]);
  loadedRefsKey = null;
  // Same rule as `select` — the boot path must not carry its own (ADR-0019, ADR-0025).
  const empty = subjectForSelection(null, subjectPlace(), isStashOid);
  const onTip = empty.kind === 'none';
  useGraph.setState({
    commits: [tip],
    rows: layout.getRows(),
    maxLane: layout.maxLane,
    hasMore: true,
    total: null,
    loading: false,
    error: null,
    lastPath: path,
    layout,
    selectedOid: onTip ? tip.oid : null,
    inspectorSubject: onTip ? { kind: 'commit', oid: tip.oid } : empty,
    selectedOids: [],
    pendingScrollIndex: null,
  });
}
