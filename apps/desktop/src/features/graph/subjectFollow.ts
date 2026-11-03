import type { CommitInfo, GraphRow } from '@bayon/core';
import { GraphLayout } from '@bayon/core';
import { logger } from '@/core/logger';
import { prepareCommitReview } from '@/core/prepareCommitReview';
import { useRepo } from '@/features/repository/store';
import { createFileViewFollower, type FileViewFollowMode } from '@/features/ui/fileViewFollow';
import {
  type InspectorSubject,
  sameSubject,
  subjectForSelection,
} from '@/features/ui/inspectorSubject';
import { useUi } from '@/features/ui/store';
import { scheduleAfterPaint } from '@/shared/afterPaint';

/** Surface that decides what an empty selection means. */
export function subjectPlace() {
  return { surface: useUi.getState().previewSurface };
}

export const isStashOid = (oid: string) => useRepo.getState().stashes.some((s) => s.oid === oid);

/**
 * All-files preference opens the commit review dock on any branch.
 * One-file reading keeps Inspector → Diff, including side-lane commits.
 */
export function syncMultiDiffForSelection(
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
  const { commits } = get();
  const commit = commits.find((c) => c.oid === oid);
  if (!commit || commit.refs.some((r) => r.kind === 'stash')) {
    ui.closeMultiDiff();
    return;
  }
  if (ui.commitDiffScope !== 'all') {
    ui.closeMultiDiff();
    return;
  }
  ui.openMultiDiff({
    oid,
    label: commit.summary || commit.shortOid || oid.slice(0, 7),
  });
}

type TrailGet = () => {
  selectedOid: string | null;
  inspectorSubject: InspectorSubject;
  commits: CommitInfo[];
  rows: readonly GraphRow[];
};
// Matches zustand `set` enough for selection + trail partials.
type StoreSet = (
  partial:
    | object
    | ((state: { find: { matches: { oid: string }[]; active: number } | null }) => object),
  replace?: false,
) => void;

const inspectorFollow = createFileViewFollower(undefined, undefined, undefined, scheduleAfterPaint);

export function disposeSubjectFollow(): void {
  inspectorFollow.dispose();
}

export function trailInspector(
  get: TrailGet,
  set: StoreSet,
  oid: string | null,
  mode: FileViewFollowMode,
) {
  if (mode === 'now' && oid && !isStashOid(oid)) {
    const repoPath = useRepo.getState().repo?.path;
    const ui = useUi.getState();
    if (repoPath)
      void prepareCommitReview(
        repoPath,
        oid,
        ui.fileView?.target.path,
        ui.ignoreWhitespace,
        () => get().selectedOid === oid && useRepo.getState().repo?.path === repoPath,
      ).catch(() => undefined);
  }
  inspectorFollow.follow(() => {
    if (get().selectedOid !== oid) return;
    void logger.perf('commit.inspector-follow', {
      oid,
      mode,
      at_ms: Math.round(performance.now()),
      path: useRepo.getState().repo?.path,
    });
    syncMultiDiffForSelection(get, oid);
    // Read the place inside the idle window: status may have landed since the key.
    const subject = subjectForSelection(oid, subjectPlace(), isStashOid);
    if (sameSubject(get().inspectorSubject, subject)) return;
    set({ inspectorSubject: subject });
  }, mode);
}

/**
 * Refresh keeps the commit on screen. A missing oid lands on HEAD — row 0 can
 * belong to another ref when this branch is behind.
 */
export function selectionAfterRefresh(
  commits: readonly Pick<CommitInfo, 'oid' | 'isHead'>[],
  selectedOid: string | null,
  stashOids: readonly string[] = [],
): { oid: string | null; scrollIndex: number | null } {
  if (selectedOid === null) return { oid: null, scrollIndex: null };
  if (commits.some((commit) => commit.oid === selectedOid) || stashOids.includes(selectedOid)) {
    return { oid: selectedOid, scrollIndex: null };
  }
  const headIndex = commits.findIndex((commit) => commit.isHead);
  const index = headIndex >= 0 ? headIndex : 0;
  const oid = commits[index]?.oid ?? null;
  return { oid, scrollIndex: oid === null ? null : index };
}

type SelectionGet = () => {
  commits: CommitInfo[];
  rows: readonly GraphRow[];
  selectedOid: string | null;
  selectedOids: string[];
  inspectorSubject: InspectorSubject;
  find: { matches: { oid: string }[]; active: number } | null;
};

/**
 * Subject follow write path (ADR-0019 / 0025). Fields still live on `useGraph`;
 * this module is the sole implementation behind `select` / `setSelection`.
 */
export function createSubjectFollowActions(get: SelectionGet, set: StoreSet) {
  let selectionVersion = 0;
  const setSelection = (
    selectedOid: string | null,
    selectedOids: string[],
    mode: FileViewFollowMode = 'now',
  ) => {
    selectionVersion += 1;
    set({ selectedOid, selectedOids, locatedOid: null });
    trailInspector(get, set, selectedOid, mode);
  };

  const select = (oid: string | null, mode: FileViewFollowMode = 'now') => {
    // A rendered HTML preview is tied to the selected subject; switching commits
    // (or clearing the selection) invalidates it. Guarded on a real change so
    // refresh paths that re-select the same oid leave the preview alone.
    if (get().selectedOid !== oid) useUi.getState().closeHtmlPreview();
    void logger.perf('commit.select', {
      oid,
      mode,
      path: useRepo.getState().repo?.path,
      at_ms: Math.round(performance.now()),
    });
    selectionVersion += 1;
    set((s: { find: { matches: { oid: string }[]; active: number } | null }) => {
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
    trailInspector(get, set, oid, mode);
  };

  return {
    selectionEpoch: () => selectionVersion,
    setSelection,
    select,
    selectHome: () => {
      select(get().commits[0]?.oid ?? null);
      set({ pendingScrollIndex: 0 });
    },
    keepSelection: () => {
      const next = selectionAfterRefresh(
        get().commits,
        get().selectedOid,
        useRepo.getState().stashes.map((stash) => stash.oid),
      );
      if (next.oid === get().selectedOid) return;
      select(next.oid);
      if (next.scrollIndex !== null) set({ pendingScrollIndex: next.scrollIndex });
    },
    flushInspector: () => {
      trailInspector(get, set, get().selectedOid, 'now');
    },
    toggleSelect: (oid: string) => {
      const s = get();
      const selectedOids = s.selectedOids.includes(oid)
        ? s.selectedOids.filter((o) => o !== oid)
        : [...s.selectedOids, oid];
      setSelection(oid, selectedOids, 'now');
    },
    rangeSelect: (oid: string) => {
      const s = get();
      const anchorIdx = s.selectedOid ? s.commits.findIndex((c) => c.oid === s.selectedOid) : -1;
      const clickedIdx = s.commits.findIndex((c) => c.oid === oid);
      if (clickedIdx < 0) return;
      if (anchorIdx < 0) {
        setSelection(oid, [oid], 'now');
        return;
      }
      const [lo, hi] = anchorIdx <= clickedIdx ? [anchorIdx, clickedIdx] : [clickedIdx, anchorIdx];
      setSelection(
        s.selectedOid,
        s.commits.slice(lo, hi + 1).map((c) => c.oid),
        'now',
      );
    },
  };
}

/** Build the tip-frame Graph seed; `apply` is `useGraph.setState`. */
export function buildGraphTipSeed(
  path: string,
  tip: CommitInfo,
): {
  commits: CommitInfo[];
  rows: readonly GraphRow[];
  maxLane: number;
  hasMore: boolean;
  total: null;
  loading: false;
  error: null;
  lastPath: string;
  layout: GraphLayout;
  selectedOid: string | null;
  inspectorSubject: InspectorSubject;
  selectedOids: string[];
  pendingScrollIndex: null;
} {
  const layout = new GraphLayout(tip.oid);
  layout.add([tip]);
  // Same rule as `select` — the boot path must not carry its own (ADR-0019, ADR-0025).
  const empty = subjectForSelection(null, subjectPlace(), isStashOid);
  const onTip = empty.kind === 'none';
  return {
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
  };
}
