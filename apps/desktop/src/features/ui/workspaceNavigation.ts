import { useGraph } from '@/features/graph/store';
import { fileViewFollowsSubject } from '@/features/ui/workspace';
import { type DesktopSurface, useUi, type WorkspaceLayoutMode } from './store';

export type FocusRegion = 'graph' | 'inspector' | 'file-view' | 'terminal';

/** Desktop parks WIP on Changes — Graph has no WIP row. */
export function graphShowsWip(layout: WorkspaceLayoutMode): boolean {
  return layout !== 'desktop';
}

/** Go to Panel destinations. Desktop Changes has no Graph island. */
export function focusableRegions(
  layout: WorkspaceLayoutMode,
  surface: DesktopSurface,
): readonly FocusRegion[] {
  const regions: FocusRegion[] = ['graph', 'inspector', 'file-view', 'terminal'];
  if (layout === 'desktop' && surface === 'changes') {
    return regions.filter((region) => region !== 'graph');
  }
  return regions;
}

/** Desktop Changes tabs own Working copy chrome. */
export function hideWorkingCopyChrome(
  layout: WorkspaceLayoutMode,
  inspectorOid: string | null,
): boolean {
  return layout === 'desktop' && inspectorOid == null;
}

function landOnChanges(): void {
  const ui = useUi.getState();
  const graph = useGraph.getState();
  if (graph.selectedOid) {
    useUi.setState({ desktopHistoryOid: graph.selectedOid });
  }
  useUi.setState({ desktopSurface: 'changes' });
  graph.select(null);
  if (!fileViewFollowsSubject(ui.fileView)) {
    useUi.getState().closeCenterDiff();
  }
  useUi.getState().focusInspector();
}

function landOnHistory(): void {
  const graph = useGraph.getState();
  useUi.setState({ desktopSurface: 'history' });
  const restore = useUi.getState().desktopHistoryOid;
  if (restore) {
    graph.select(restore);
  } else {
    graph.selectHome();
  }
  useUi.getState().focusGraph();
}

/** Working copy. Desktop switches to Changes; other layouts select WIP and focus Graph. */
export function showChanges(): void {
  const ui = useUi.getState();
  if (ui.workspaceLayout === 'desktop') {
    landOnChanges();
    return;
  }
  useGraph.getState().select(null);
  ui.focusGraph();
}

/** Commit graph. Desktop switches to History; other layouts only focus Graph. */
export function showHistory(): void {
  const ui = useUi.getState();
  if (ui.workspaceLayout === 'desktop') {
    landOnHistory();
    return;
  }
  ui.focusGraph();
}

/** Enter Desktop layout on Changes. No-op when already there (StatusBar reset stays separate). */
export function enterDesktop(): void {
  if (useUi.getState().workspaceLayout === 'desktop') return;
  useUi.getState().setWorkspaceLayout('desktop');
  landOnChanges();
}
