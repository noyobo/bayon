import { Kbd, PaneEmpty } from '@angkorgit/design-system';
import { FileText } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Group, Panel, useDefaultLayout } from 'react-resizable-panels';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { BlamePanel } from '@/features/blame/BlamePanel';
import { DiffPanel } from '@/features/diff/DiffPanel';
import { RangeDiffPanel } from '@/features/diff/RangeDiffPanel';
import { EditorPanel } from '@/features/editor/EditorPanel';
import { CommitGraph } from '@/features/graph/CommitGraph';
import { FileHistoryPanel } from '@/features/history/FileHistoryPanel';
import { Inspector } from '@/features/inspector/Inspector';
import { type RangeDiffTarget, useUi } from './store';
import { type FileView, workspaceView } from './workspace';

const TerminalPanel = lazy(() =>
  import('@/features/terminal/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
);

const DIFF_DOCK_DEFAULT_SIZE = '48%';
/** Graph column floor — GraphFindBar is `w-72` + PaneHeader `px-3` + trailing icons. */
const PREVIEW_GRAPH_MIN_PX = 350;
const PREVIEW_INSPECTOR_MIN_PX = 300;

function useSavedLayout(id: string, panelIds?: string[]) {
  return useDefaultLayout({
    id,
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
    panelIds,
  });
}

function FileViewHost({ fileView, empty }: { fileView: FileView | null; empty: boolean }) {
  if (fileView?.kind === 'history') return <FileHistoryPanel file={fileView.target.path} />;
  if (fileView?.kind === 'blame') return <BlamePanel target={fileView.target} />;
  if (fileView) return <DiffPanel target={fileView.target} />;
  if (empty) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title="Select a file to preview"
        description="Diff, Blame, and History open in this dock."
      >
        <p className="flex items-center gap-1.5 text-[11px] text-faint">
          <Kbd className="h-5 min-w-5 text-[10px]">↑</Kbd>
          <Kbd className="h-5 min-w-5 text-[10px]">↓</Kbd>
          <span>in Files</span>
        </p>
      </PaneEmpty>
    );
  }
  return null;
}

function GraphPane({
  repoPath,
  covered,
  rangeDiff,
  centerEditor,
}: {
  repoPath: string;
  covered: boolean;
  rangeDiff: RangeDiffTarget | null;
  centerEditor: string | null;
}) {
  return (
    <>
      <div className={covered ? 'hidden' : 'h-full'}>
        <CommitGraph key={repoPath} />
      </div>
      {centerEditor ? (
        <EditorPanel key={centerEditor} file={centerEditor} />
      ) : rangeDiff ? (
        <RangeDiffPanel
          fromOid={rangeDiff.fromOid}
          toOid={rangeDiff.toOid}
          fromLabel={rangeDiff.fromLabel}
          toLabel={rangeDiff.toLabel}
        />
      ) : null}
    </>
  );
}

function TerminalSlot() {
  return (
    <Suspense fallback={null}>
      <TerminalPanel />
    </Suspense>
  );
}

export function WorkspaceLayout({ repoPath }: { repoPath: string }) {
  const terminalOpen = useUi((s) => s.terminalOpen);
  const fileView = useUi((s) => s.fileView);
  const rangeDiff = useUi((s) => s.rangeDiff);
  const centerEditor = useUi((s) => s.centerEditor);
  const view = workspaceView({ centerEditor });

  const previewLayout = useSavedLayout(
    'angkorgit-preview-v3',
    terminalOpen ? ['main', 'terminal'] : ['main'],
  );
  const previewColsLayout = useSavedLayout('angkorgit-preview-cols-v3');

  const graph = (
    <GraphPane
      repoPath={repoPath}
      covered={view.graphCovered}
      rangeDiff={rangeDiff}
      centerEditor={centerEditor}
    />
  );

  return (
    <div className="h-full" data-workspace-layout="preview">
      <Group
        orientation="vertical"
        id="angkorgit-preview-v3"
        defaultLayout={previewLayout.defaultLayout}
        onLayoutChanged={previewLayout.onLayoutChanged}
      >
        <Panel id="main" minSize="30%">
          <div className="relative isolate h-full min-h-0 w-full">
            {view.showDiffDock ? (
              <Group
                orientation="horizontal"
                id="angkorgit-preview-cols-v3"
                defaultLayout={previewColsLayout.defaultLayout}
                onLayoutChanged={previewColsLayout.onLayoutChanged}
              >
                <Panel id="graph" defaultSize="28%" minSize={PREVIEW_GRAPH_MIN_PX}>
                  {graph}
                </Panel>
                <ResizeSeparator className="w-px" />
                <Panel
                  id="inspector"
                  defaultSize="24%"
                  minSize={PREVIEW_INSPECTOR_MIN_PX}
                  maxSize="40%"
                >
                  <Inspector />
                </Panel>
                <ResizeSeparator className="w-px" />
                <Panel id="diff" defaultSize={DIFF_DOCK_DEFAULT_SIZE} minSize="22%">
                  <FileViewHost fileView={fileView} empty />
                </Panel>
              </Group>
            ) : (
              graph
            )}
          </div>
        </Panel>
        {terminalOpen && (
          <>
            <ResizeSeparator className="h-px" />
            <Panel id="terminal" defaultSize="30%" minSize="12%" maxSize="60%">
              <TerminalSlot />
            </Panel>
          </>
        )}
      </Group>
    </div>
  );
}
