import { logger } from '@/core/logger';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { fileViewFollowsSubject } from '@/features/ui/workspace';
import { type PreviewSurface, useUi, type WorkspaceLayoutMode } from './store';

export type FocusRegion = 'graph' | 'inspector' | 'file-view' | 'terminal';

/** Preview parks WIP on Changes — Graph has no WIP row. */
export function graphShowsWip(layout: WorkspaceLayoutMode): boolean {
  return layout !== 'preview';
}

/**
 * Whether the Graph list renders a WIP row — it drives painting and the keyboard
 * cursor. Not `showsWorkingCopy`, which answers what an empty selection *means*:
 * Preview Changes is the working copy without any Graph row to stand for it.
 * `dirty` is `showsWip(repo)`, so provisional boot dirt counts.
 */
export function graphHasWipRow(layout: WorkspaceLayoutMode, dirty: boolean): boolean {
  return graphShowsWip(layout) && dirty;
}

/** Go to Panel destinations. Preview Changes has no Graph island. */
export function focusableRegions(
  layout: WorkspaceLayoutMode,
  surface: PreviewSurface,
  multiDiffOpen = false,
): readonly FocusRegion[] {
  const regions: FocusRegion[] = ['graph', 'inspector', 'file-view', 'terminal'];
  return regions.filter((region) => {
    if (region === 'graph' && layout === 'preview' && surface === 'changes') return false;
    // MultiDiff already owns the files — Inspector would be an empty column.
    if (region === 'inspector' && multiDiffOpen) return false;
    return true;
  });
}

/**
 * History tab restore: only re-select a parked oid that is still known.
 * Amend / rebase / drop leave a stale `previewHistoryOid` that would otherwise
 * hit ODB NotFound in CommitPane.
 */
export function resolveHistoryRestoreOid(
  parked: string | null,
  knownOids: readonly string[],
): string | null {
  if (!parked) return null;
  return knownOids.includes(parked) ? parked : null;
}

/** Clear the parked Preview History oid (path change or explicit drop). */
export function clearParkedHistoryOid(oid?: string): void {
  const parked = useUi.getState().previewHistoryOid;
  if (oid !== undefined && parked !== oid) return;
  if (parked === null) return;
  useUi.setState({ previewHistoryOid: null });
}

/** Drop the park when the oid is no longer in the known set. */
export function parkHistoryOidIfStale(knownOids: readonly string[]): void {
  const parked = useUi.getState().previewHistoryOid;
  const restore = resolveHistoryRestoreOid(parked, knownOids);
  if (parked && !restore) {
    useUi.setState({ previewHistoryOid: null });
    void logger.warn('preview history restore skipped; oid gone', {
      oid: parked,
      commitCount: knownOids.length,
      path: useRepo.getState().repo?.path ?? null,
    });
  }
}

function landOnChanges(): void {
  const ui = useUi.getState();
  const graph = useGraph.getState();
  if (graph.selectedOid) {
    useUi.setState({ previewHistoryOid: graph.selectedOid });
  }
  useUi.setState({ previewSurface: 'changes' });
  graph.select(null);
  if (!fileViewFollowsSubject(ui.fileView)) {
    useUi.getState().closeCenterDiff();
  }
  useUi.getState().focusInspector();
}

function landOnHistory(): void {
  const graph = useGraph.getState();
  useUi.setState({ previewSurface: 'history' });
  const parked = useUi.getState().previewHistoryOid;
  const known = [
    ...graph.commits.map((c) => c.oid),
    ...useRepo.getState().stashes.map((s) => s.oid),
  ];
  const restore = resolveHistoryRestoreOid(parked, known);
  if (parked && !restore) {
    clearParkedHistoryOid();
    void logger.warn('preview history restore skipped; oid gone', {
      oid: parked,
      commitCount: graph.commits.length,
      path: useRepo.getState().repo?.path ?? null,
    });
  }
  if (restore) {
    graph.select(restore);
  } else {
    graph.selectHome();
  }
  useUi.getState().focusGraph();
}

/** Working copy. Preview switches to Changes; Standard selects WIP and focuses Graph. */
export function showChanges(): void {
  const ui = useUi.getState();
  if (ui.workspaceLayout === 'preview') {
    landOnChanges();
    return;
  }
  useGraph.getState().select(null);
  ui.focusGraph();
}

/** Commit graph. Preview switches to History; Standard only focuses Graph. */
export function showHistory(): void {
  const ui = useUi.getState();
  if (ui.workspaceLayout === 'preview') {
    landOnHistory();
    return;
  }
  ui.focusGraph();
}

/** Enter Preview layout on Changes. No-op when already there (StatusBar reset stays separate). */
export function enterPreview(): void {
  if (useUi.getState().workspaceLayout === 'preview') return;
  useUi.getState().setWorkspaceLayout('preview');
  landOnChanges();
}

/** Enter Standard layout. StatusBar reset-on-reclick stays on `setWorkspaceLayout`. */
export function enterStandard(): void {
  if (useUi.getState().workspaceLayout === 'standard') return;
  useUi.getState().setWorkspaceLayout('standard');
}
