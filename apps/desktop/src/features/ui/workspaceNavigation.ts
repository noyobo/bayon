import { useGraph } from '@/features/graph/store';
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
): readonly FocusRegion[] {
  const regions: FocusRegion[] = ['graph', 'inspector', 'file-view', 'terminal'];
  if (layout === 'preview' && surface === 'changes') {
    return regions.filter((region) => region !== 'graph');
  }
  return regions;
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
  const restore = useUi.getState().previewHistoryOid;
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
