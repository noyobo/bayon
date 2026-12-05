import type { CommitInfo, GraphScope, HistoryPage, HistoryPosition } from '@bayon/core';
import { GraphLayout, type GraphRow, graphScopeRefs } from '@bayon/core';
import { create } from 'zustand';
import { ipc } from '@/core/ipc';
import { useRepo } from '@/features/repository/store';
import type { FileViewFollowMode } from '@/features/ui/fileViewFollow';
import { type InspectorSubject, showsWorkingCopy } from '@/features/ui/inspectorSubject';
import { clearParkedHistoryOid, parkHistoryOidIfStale } from '@/features/ui/workspaceNavigation';
import {
  AUTO_SCOPE,
  incomingFor,
  nextPickedScope,
  persistIncoming,
  persistScope,
  scopeFor,
  scopeUsesIncoming,
} from './graphScopes';
import {
  buildGraphTipSeed,
  createSubjectFollowActions,
  disposeSubjectFollow,
  subjectPlace,
} from './subjectFollow';

export { AUTO_SCOPE } from './graphScopes';

const PAGE_SIZE = 200;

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

  open: (path: string) => Promise<void>;
  reload: (path: string) => Promise<void>;
  loadMore: (path: string) => Promise<void>;
  /** Reload when the scope now resolves to other refs — the branch list lands after the walk. */
  rescopeIfStale: (path: string) => void;
  setScope: (path: string, scope: GraphScope) => void;
  selectCurrentScope: (path: string) => void;
  selectAllScope: (path: string) => void;
  toggleScopeRef: (path: string, name: string, checked: boolean) => void;
  selectPickedScope: (path: string, names: string[]) => void;
  toggleIncoming: (path: string) => void;
  retargetBranchFilter: (from: string, to: string) => void;
  setFind: (path: string, query: FindQuery, since?: number) => Promise<string | null>;
  selectionEpoch: () => number;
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
  /** Keep the current commit after a refresh. A missing oid lands on HEAD. */
  keepSelection: () => void;
  flushInspector: () => void;
  toggleSelect: (oid: string) => void;
  rangeSelect: (oid: string) => void;
  clearPendingScroll: () => void;
}

let requestSeq = 0;
let countSeq = 0;
let findSeq = 0;
/** Refs the loaded rows came from, so a refresh keeps its pages but a new scope resets them. */
let loadedRefsKey: string | null = null;

const refsKey = (refs: readonly string[]) => refs.join('\n');

const errorText = (error: unknown) =>
  (error as { message?: string } | undefined)?.message ?? String(error);

/** Walk tips for the current scope. `all` sends `[]`, which the engine reads as every ref. */
function historyRefs(scope: GraphScope): string[] {
  const { repo, branches } = useRepo.getState();
  const path = useGraph.getState().lastPath;
  const incoming = path ? incomingFor(path) : true;
  return graphScopeRefs(scope, repo, branches, { incoming });
}

const sameQuery = (a: FindQuery | null, b: FindQuery) =>
  a !== null && a.text === b.text && a.author === b.author;

export const useGraph = create<GraphState>((set, get) => {
  const follow = createSubjectFollowActions(get, set);

  const appendPage = (page: HistoryPage, layout: GraphLayout) => {
    const { commits } = get();
    layout.add(page.commits);
    set({
      commits: [...commits, ...page.commits],
      rows: [...layout.getRows()],
      maxLane: layout.maxLane,
      hasMore: page.hasMore,
      loading: false,
      error: null,
    });
  };

  const requestHistoryCount = (path: string, refs: string[], seq: number) => {
    // Own seq — `fetchMore` bumps `requestSeq` on every page and must not drop this.
    void ipc.historyCount(path, refs).then(
      (total) => {
        if (seq !== countSeq || get().lastPath !== path) return;
        if (refsKey(historyRefs(get().scope)) !== refsKey(refs)) return;
        set({ total });
      },
      () => undefined,
    );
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
    persistScope(path, scope);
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
      if (get().lastPath === path) await get().open(path);
    },

    open: async (path: string) => {
      // The active repository can change before RepositoryPage opens its Graph.
      const isActive = () => useRepo.getState().repo?.path === path;
      if (!isActive()) return;
      const samePath = get().lastPath === path;
      if (samePath) {
        const scope = get().scope;
        if (scope.kind === 'refs') {
          const names = scope.names.filter((name) =>
            useRepo.getState().branches.some((b) => b.name === name),
          );
          if (names.length === 0) {
            set({ scope: AUTO_SCOPE });
            persistScope(path, AUTO_SCOPE);
          } else if (names.length !== scope.names.length) {
            const next: GraphScope = { kind: 'refs', names };
            set({ scope: next });
            persistScope(path, next);
          }
        }
      }
      if (!samePath) {
        findSeq += 1;
        disposeSubjectFollow();
        clearParkedHistoryOid();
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
          scope: scopeFor(path),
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
      const thisCount = ++countSeq;
      const isCurrent = () => seq === requestSeq && isActive() && get().lastPath === path;
      set({ loading: true });
      try {
        const page = await ipc.history(path, {
          skip: 0,
          limit: loadedCount > PAGE_SIZE ? Math.max(PAGE_SIZE, loadedCount) : PAGE_SIZE,
          refs,
        });
        if (!isCurrent()) return;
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
          layout,
          loading: false,
          error: null,
        });
        requestHistoryCount(path, refs, thisCount);
        // Parked Preview History oid may have been rewritten away (amend / rebase).
        const known = [
          ...page.commits.map((c) => c.oid),
          ...useRepo.getState().stashes.map((s) => s.oid),
        ];
        parkHistoryOidIfStale(known);
        // Nothing selected and no working copy to stand in for it — land on a commit.
        if (get().selectedOid === null && !showsWorkingCopy(subjectPlace())) {
          // HEAD first: on a branch that is behind, row 0 belongs to another ref.
          const head = page.commits.find((c) => c.isHead) ?? page.commits[0];
          get().select(head?.oid ?? null);
        }
      } catch (error) {
        if (isCurrent()) set({ loading: false, error: errorText(error) });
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
      if (!from || from === to || scope.kind !== 'refs' || !scope.names.includes(from)) return;
      const next: GraphScope = {
        kind: 'refs',
        names: scope.names.map((name) => (name === from ? to : name)),
      };
      set({ scope: next });
      const path = get().lastPath;
      if (path) persistScope(path, next);
    },

    setScope: (path, scope) => {
      void applyScope(path, scope);
    },

    selectCurrentScope: (path) => {
      if (get().lastPath === path && get().scope.kind === 'auto') return;
      void applyScope(path, AUTO_SCOPE);
    },

    selectAllScope: (path) => {
      if (get().lastPath === path && get().scope.kind === 'all') return;
      void applyScope(path, { kind: 'all' });
    },

    toggleScopeRef: (path, name, checked) => {
      const current = get().lastPath === path ? get().scope : scopeFor(path);
      void applyScope(path, nextPickedScope(current, name, checked));
    },

    selectPickedScope: (path, names) => {
      const clean = names.filter((name) => name.length > 0);
      void applyScope(path, clean.length === 0 ? AUTO_SCOPE : { kind: 'refs', names: clean });
    },

    toggleIncoming: (path) => {
      persistIncoming(path, !incomingFor(path));
      if (get().lastPath === path && scopeUsesIncoming(get().scope)) void get().reload(path);
    },

    setFind: async (path, query, since) => {
      const text = query.text.trim();
      const author = query.author.trim();
      findSeq += 1;
      if (!text && !author) {
        set({ find: null, locatedOid: null });
        return null;
      }
      const seq = findSeq;
      const selectedAt = since ?? follow.selectionEpoch();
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
        const selectionChanged = follow.selectionEpoch() !== selectedAt;
        const active = result.matches.findIndex((match) => match.oid === get().selectedOid);
        set({
          find: {
            ...wanted,
            matches: result.matches,
            truncated: result.truncated,
            active: selectionChanged && active >= 0 ? active : 0,
            loading: false,
          },
        });
        if (selectionChanged) return null;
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
      const selectedAt = follow.selectionEpoch();
      const queryAt = findSeq;
      const ok = await ensureLoaded(path, target.index);
      if (
        !ok ||
        get().lastPath !== path ||
        queryAt !== findSeq ||
        selectedAt !== follow.selectionEpoch()
      )
        return null;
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

    selectionEpoch: follow.selectionEpoch,
    setSelection: follow.setSelection,
    select: follow.select,
    selectHome: follow.selectHome,
    keepSelection: follow.keepSelection,
    flushInspector: follow.flushInspector,
    toggleSelect: follow.toggleSelect,
    rangeSelect: follow.rangeSelect,

    clearPendingScroll: () => set({ pendingScrollIndex: null }),
  };
});

/** One real HEAD row, before `history_list` replaces it. Lane 0 is that commit. */
export function seedGraphTip(path: string, tip: CommitInfo): void {
  loadedRefsKey = null;
  useGraph.setState(buildGraphTipSeed(path, tip));
}
