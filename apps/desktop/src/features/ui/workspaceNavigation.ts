import { logger } from '@/core/logger';
import { useGraph } from '@/features/graph/store';
import { useRepo } from '@/features/repository/store';
import { workingCopyPreviewTarget } from '@/features/ui/workspace';
import { type PreviewSurface, useUi } from './store';

export type FocusRegion = 'graph' | 'inspector' | 'file-view' | 'terminal';

/** Go to Panel destinations. Changes has no Graph island. */
export function focusableRegions(
  surface: PreviewSurface,
  multiDiffOpen = false,
): readonly FocusRegion[] {
  const regions: FocusRegion[] = ['graph', 'inspector', 'file-view', 'terminal'];
  return regions.filter((region) => {
    if (region === 'graph' && surface === 'changes') return false;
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

/** Dock follows a working-copy row. Empty list is the only time the dock clears. */
function showWorkingCopyFile(): void {
  const ui = useUi.getState();
  const target = workingCopyPreviewTarget(
    useRepo.getState().status?.files ?? [],
    ui.selectedFile?.path ?? ui.fileView?.target.path ?? null,
  );
  if (!target) {
    ui.closeCenterDiff();
    return;
  }
  ui.openCenterDiff(target);
}

function landOnChanges(): void {
  const graph = useGraph.getState();
  if (graph.selectedOid) {
    useUi.setState({ previewHistoryOid: graph.selectedOid });
  }
  useUi.setState({ previewSurface: 'changes' });
  graph.select(null);
  showWorkingCopyFile();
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

/** Working copy: Changes surface. */
export function showChanges(): void {
  landOnChanges();
}

/** Commit graph: History surface. */
export function showHistory(): void {
  landOnHistory();
}
