import { useGraph } from '@/features/graph/store';
import { fileViewFollowsSubject } from '@/features/ui/workspace';
import { type DesktopSurface, useUi } from './store';

/** Switch Changes / History inside Desktop layout (session surface + selection). */
export function switchDesktopSurface(surface: DesktopSurface): void {
  const ui = useUi.getState();
  const graph = useGraph.getState();

  if (surface === 'changes') {
    if (graph.selectedOid) {
      useUi.setState({ desktopHistoryOid: graph.selectedOid });
    }
    useUi.setState({ desktopSurface: 'changes' });
    graph.select(null);
    if (!fileViewFollowsSubject(ui.fileView)) {
      useUi.getState().closeCenterDiff();
    }
    useUi.getState().focusInspector();
    return;
  }

  useUi.setState({ desktopSurface: 'history' });
  const restore = useUi.getState().desktopHistoryOid;
  if (restore) {
    graph.select(restore);
  } else {
    graph.selectHome();
  }
  useUi.getState().focusGraph();
}
