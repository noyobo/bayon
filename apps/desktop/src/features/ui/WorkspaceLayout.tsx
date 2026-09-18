import { cn, IslandPanel, Kbd, PaneEmpty } from '@angkorgit/design-system';
import { FileText } from 'lucide-react';
import { lazy, type ReactNode, Suspense, useEffect, useLayoutEffect } from 'react';
import { Group, Panel, useDefaultLayout } from 'react-resizable-panels';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { BlamePanel } from '@/features/blame/BlamePanel';
import { DiffPanel } from '@/features/diff/DiffPanel';
import { RangeDiffPanel } from '@/features/diff/RangeDiffPanel';
import { EditorPanel } from '@/features/editor/EditorPanel';
import { BrowserView } from '@/features/forge/BrowserView';
import { CommitGraph } from '@/features/graph/CommitGraph';
import { FileHistoryPanel } from '@/features/history/FileHistoryPanel';
import { Inspector } from '@/features/inspector/Inspector';
import { loadTerminalPanel } from '@/features/terminal/preload';
import { type BrowserViewTarget, type RangeDiffTarget, useUi } from './store';
import { type FileView, workspaceView } from './workspace';

const TerminalPanel = lazy(loadTerminalPanel);

const STANDARD_DIFF_DEFAULT = '48%';
/** Graph column floor — GraphFindBar is `w-72` + PaneHeader `p-1.5` + trailing icons. */
const STANDARD_GRAPH_MIN_PX = 350;
const STANDARD_INSPECTOR_MIN_PX = 300;
/** Preview left stack floor — WC + commit box stay usable. */
const PREVIEW_LEFT_MIN_PX = 400;
const PREVIEW_DIFF_MIN = '22%';

const OLD_STANDARD_COLS_KEY = 'react-resizable-panels:angkorgit-preview-cols-v3';
const NEW_STANDARD_COLS_KEY = 'react-resizable-panels:angkorgit-standard-cols-v1';

function migrateStandardColsStorage() {
  try {
    if (localStorage.getItem(NEW_STANDARD_COLS_KEY)) return;
    const old = localStorage.getItem(OLD_STANDARD_COLS_KEY);
    if (old) localStorage.setItem(NEW_STANDARD_COLS_KEY, old);
  } catch {
    // private mode / quota
  }
}

function useSavedLayout(id: string, panelIds?: string[]) {
  return useDefaultLayout({
    id,
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
    panelIds,
  });
}

function Island({ children, id, label }: { children: ReactNode; id: string; label: string }) {
  return (
    <IslandPanel islandId={id} label={label}>
      {children}
    </IslandPanel>
  );
}

function FileViewHost({
  fileView,
  browserView,
  empty,
}: {
  fileView: FileView | null;
  browserView: BrowserViewTarget | null;
  empty: boolean;
}) {
  if (browserView) return <BrowserView target={browserView} />;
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
  const workspaceLayout = useUi((s) => s.workspaceLayout);
  const fileView = useUi((s) => s.fileView);
  const browserView = useUi((s) => s.browserView);
  const rangeDiff = useUi((s) => s.rangeDiff);
  const centerEditor = useUi((s) => s.centerEditor);
  const view = workspaceView({ centerEditor });

  useLayoutEffect(() => {
    migrateStandardColsStorage();
  }, []);

  // Warm the xterm chunk while the workspace is idle; first open still spawns the PTY.
  useEffect(() => {
    let cancelled = false;
    const warm = () => {
      if (!cancelled) void loadTerminalPanel();
    };
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm);
      return () => {
        cancelled = true;
        cancelIdleCallback(id);
      };
    }
    const id = window.setTimeout(warm, 1);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [repoPath]);

  const mainLayout = useSavedLayout(
    'angkorgit-preview-v3',
    terminalOpen ? ['main', 'terminal'] : ['main'],
  );
  const standardColsLayout = useSavedLayout('angkorgit-standard-cols-v1');
  const previewColsLayout = useSavedLayout('angkorgit-preview-cols-v1');
  const previewLeftLayout = useSavedLayout('angkorgit-preview-left-v1');

  const graph = (
    <GraphPane
      repoPath={repoPath}
      covered={view.graphCovered}
      rangeDiff={rangeDiff}
      centerEditor={centerEditor}
    />
  );

  const columns = view.showDiffDock ? (
    workspaceLayout === 'preview' ? (
      <Group
        orientation="horizontal"
        id="angkorgit-preview-cols-v1"
        defaultLayout={previewColsLayout.defaultLayout}
        onLayoutChanged={previewColsLayout.onLayoutChanged}
        className="h-full"
      >
        <Panel id="left" defaultSize="20%" minSize={PREVIEW_LEFT_MIN_PX}>
          <Group
            orientation="vertical"
            id="angkorgit-preview-left-v1"
            defaultLayout={previewLeftLayout.defaultLayout}
            onLayoutChanged={previewLeftLayout.onLayoutChanged}
            className="h-full"
          >
            <Panel id="inspector" defaultSize="70%" minSize="20%">
              <Island id="inspector" label="Inspector">
                <Inspector />
              </Island>
            </Panel>
            <ResizeSeparator className="h-1.5" />
            <Panel id="graph" defaultSize="30%" minSize="15%">
              <Island id="graph" label="Commit graph">
                {graph}
              </Island>
            </Panel>
          </Group>
        </Panel>
        <ResizeSeparator className="w-1.5" />
        <Panel id="diff" defaultSize="80%" minSize={PREVIEW_DIFF_MIN}>
          <Island id="file-view" label="File view">
            <FileViewHost fileView={fileView} browserView={browserView} empty />
          </Island>
        </Panel>
      </Group>
    ) : (
      <Group
        orientation="horizontal"
        id="angkorgit-standard-cols-v1"
        defaultLayout={standardColsLayout.defaultLayout}
        onLayoutChanged={standardColsLayout.onLayoutChanged}
        className="h-full"
      >
        <Panel id="graph" defaultSize="28%" minSize={STANDARD_GRAPH_MIN_PX}>
          <Island id="graph" label="Commit graph">
            {graph}
          </Island>
        </Panel>
        <ResizeSeparator className="w-1.5" />
        <Panel id="inspector" defaultSize="24%" minSize={STANDARD_INSPECTOR_MIN_PX} maxSize="40%">
          <Island id="inspector" label="Inspector">
            <Inspector />
          </Island>
        </Panel>
        <ResizeSeparator className="w-1.5" />
        <Panel id="diff" defaultSize={STANDARD_DIFF_DEFAULT} minSize="22%">
          <Island id="file-view" label="File view">
            <FileViewHost fileView={fileView} browserView={browserView} empty />
          </Island>
        </Panel>
      </Group>
    )
  ) : (
    <Island id="graph" label="Commit graph">
      {graph}
    </Island>
  );

  return (
    <div className="h-full bg-canvas" data-workspace-layout={workspaceLayout}>
      <Group
        orientation="vertical"
        id="angkorgit-preview-v3"
        defaultLayout={mainLayout.defaultLayout}
        onLayoutChanged={mainLayout.onLayoutChanged}
        className="h-full"
      >
        <Panel id="main" minSize="30%">
          <div
            className={cn(
              'relative isolate h-full min-h-0 w-full px-island pt-island',
              !terminalOpen && 'pb-island',
            )}
          >
            {columns}
          </div>
        </Panel>
        {terminalOpen && (
          <>
            <ResizeSeparator className="h-1.5" />
            <Panel id="terminal" defaultSize="30%" minSize="12%" maxSize="60%">
              <div className="h-full px-island pb-island">
                <Island id="terminal" label="Terminal">
                  <TerminalSlot />
                </Island>
              </div>
            </Panel>
          </>
        )}
      </Group>
    </div>
  );
}
