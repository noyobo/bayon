import { cn, IslandPanel, Kbd, PaneEmpty, Spinner } from '@angkorgit/design-system';
import { FileText } from 'lucide-react';
import { Activity, lazy, type ReactNode, Suspense, useEffect, useLayoutEffect } from 'react';
import { Group, Panel, useDefaultLayout, useGroupRef } from 'react-resizable-panels';
import { scheduleBootLayout } from '@/app/bootLayout';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { CommitGraph } from '@/features/graph/CommitGraph';
import { Inspector } from '@/features/inspector/Inspector';
import { loadTerminalPanel } from '@/features/terminal/preload';
import { whenIdle } from '@/shared/idle';
import { DesktopSurfaceTabs } from './DesktopSurfaceTabs';
import { type BrowserViewTarget, type MultiDiffTarget, type RangeDiffTarget, useUi } from './store';
import { type FileView, workspaceView } from './workspace';

function loadDiffPanel() {
  return import('@/features/diff/DiffPanel').then((m) => ({ default: m.DiffPanel }));
}

const TerminalPanel = lazy(loadTerminalPanel);
const DiffPanel = lazy(loadDiffPanel);
const MultiDiffPanel = lazy(() =>
  import('@/features/diff/MultiDiffPanel').then((m) => ({ default: m.MultiDiffPanel })),
);
const RangeDiffPanel = lazy(() =>
  import('@/features/diff/RangeDiffPanel').then((m) => ({ default: m.RangeDiffPanel })),
);
const BlamePanel = lazy(() =>
  import('@/features/blame/BlamePanel').then((m) => ({ default: m.BlamePanel })),
);
const EditorPanel = lazy(() =>
  import('@/features/editor/EditorPanel').then((m) => ({ default: m.EditorPanel })),
);
const BrowserView = lazy(() =>
  import('@/features/forge/BrowserView').then((m) => ({ default: m.BrowserView })),
);
const FileHistoryPanel = lazy(() =>
  import('@/features/history/FileHistoryPanel').then((m) => ({ default: m.FileHistoryPanel })),
);

function PaneFallback() {
  return (
    <div className="flex h-full items-center justify-center">
      <Spinner className="size-4" />
    </div>
  );
}

const STANDARD_DIFF_DEFAULT = '48%';
/** Graph column floor — GraphFindBar is `w-72` + PaneHeader `p-1.5` + trailing icons. */
const STANDARD_GRAPH_MIN_PX = 350;
const STANDARD_INSPECTOR_MIN_PX = 300;
/** Preview left stack floor — WC + commit box stay usable. */
const PREVIEW_LEFT_MIN_PX = 400;
const PREVIEW_DIFF_MIN = '22%';
/** Desktop Changes left floor — WC + commit box stay usable. */
const DESKTOP_LEFT_MIN_PX = 320;
const STANDARD_DEFAULT_LAYOUT = { graph: 28, inspector: 24, diff: 48 };
const PREVIEW_DEFAULT_LAYOUT = { left: 20, diff: 80 };
const PREVIEW_LEFT_DEFAULT_LAYOUT = { inspector: 70, graph: 30 };
/** Shared left|right shell so Changes ↔ History keeps the same left width. */
const DESKTOP_DEFAULT_LAYOUT = { left: 32, right: 68 };
const DESKTOP_HISTORY_RIGHT_DEFAULT_LAYOUT = { inspector: 32, diff: 68 };

const OLD_STANDARD_COLS_KEY = 'react-resizable-panels:angkorgit-preview-cols-v3';
const NEW_STANDARD_COLS_KEY = 'react-resizable-panels:angkorgit-standard-cols-v1';
const PREVIEW_COLS_KEY = 'react-resizable-panels:angkorgit-preview-cols-v1';
const PREVIEW_LEFT_KEY = 'react-resizable-panels:angkorgit-preview-left-v1';
const DESKTOP_COLS_KEY = 'react-resizable-panels:angkorgit-desktop-cols-v1';
const DESKTOP_HISTORY_RIGHT_KEY = 'react-resizable-panels:angkorgit-desktop-history-right-v1';
/** Legacy keys cleared on reset / migration. */
const DESKTOP_CHANGES_KEY = 'react-resizable-panels:angkorgit-desktop-changes-v1';
const DESKTOP_HISTORY_KEY = 'react-resizable-panels:angkorgit-desktop-history-v1';

function migrateStandardColsStorage() {
  try {
    if (localStorage.getItem(NEW_STANDARD_COLS_KEY)) return;
    const old = localStorage.getItem(OLD_STANDARD_COLS_KEY);
    if (old) localStorage.setItem(NEW_STANDARD_COLS_KEY, old);
  } catch {
    // private mode / quota
  }
}

function clearSavedLayouts(...keys: string[]) {
  try {
    for (const key of keys) localStorage.removeItem(key);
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
  multiDiff,
  empty,
}: {
  fileView: FileView | null;
  browserView: BrowserViewTarget | null;
  multiDiff: MultiDiffTarget | null;
  empty: boolean;
}) {
  if (browserView)
    return (
      <Suspense fallback={<PaneFallback />}>
        <BrowserView target={browserView} />
      </Suspense>
    );
  if (multiDiff)
    return (
      <Suspense fallback={<PaneFallback />}>
        <MultiDiffPanel oid={multiDiff.oid} />
      </Suspense>
    );
  if (fileView?.kind === 'history')
    return (
      <Suspense fallback={<PaneFallback />}>
        <FileHistoryPanel file={fileView.target.path} />
      </Suspense>
    );
  if (fileView?.kind === 'blame')
    return (
      <Suspense fallback={<PaneFallback />}>
        <BlamePanel target={fileView.target} />
      </Suspense>
    );
  if (fileView)
    // The dock stays full height while the chunk arrives. A null fallback
    // collapsed the empty state, then the diff grew in afterwards.
    return (
      <Suspense fallback={<div className="h-full" />}>
        <DiffPanel target={fileView.target} />
      </Suspense>
    );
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
        <Suspense fallback={<PaneFallback />}>
          <EditorPanel key={centerEditor} file={centerEditor} />
        </Suspense>
      ) : rangeDiff ? (
        <Suspense fallback={<PaneFallback />}>
          <RangeDiffPanel
            fromOid={rangeDiff.fromOid}
            toOid={rangeDiff.toOid}
            fromLabel={rangeDiff.fromLabel}
            toLabel={rangeDiff.toLabel}
          />
        </Suspense>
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
  const desktopSurface = useUi((s) => s.desktopSurface);
  const workspaceLayoutResetRequest = useUi((s) => s.workspaceLayoutResetRequest);
  const fileView = useUi((s) => s.fileView);
  const browserView = useUi((s) => s.browserView);
  const rangeDiff = useUi((s) => s.rangeDiff);
  const multiDiff = useUi((s) => s.multiDiff);
  const centerEditor = useUi((s) => s.centerEditor);
  const view = workspaceView({ centerEditor });

  useLayoutEffect(() => {
    migrateStandardColsStorage();
  }, []);

  // Persist island geometry for the next cold-start shell (idle; hide flushes too).
  useEffect(() => {
    scheduleBootLayout(workspaceLayout, terminalOpen);
  }, [workspaceLayout, terminalOpen]);

  // Warm the xterm chunk while the workspace is idle; first open still spawns the PTY.
  useEffect(() => whenIdle(() => void loadTerminalPanel(), 2000), [repoPath]);
  useEffect(() => whenIdle(() => void loadDiffPanel(), 800), [repoPath]);

  const mainLayout = useSavedLayout(
    'angkorgit-preview-v3',
    terminalOpen ? ['main', 'terminal'] : ['main'],
  );
  const standardColsLayout = useSavedLayout('angkorgit-standard-cols-v1');
  const previewColsLayout = useSavedLayout('angkorgit-preview-cols-v1');
  const previewLeftLayout = useSavedLayout('angkorgit-preview-left-v1');
  const desktopColsLayout = useSavedLayout('angkorgit-desktop-cols-v1');
  const desktopHistoryRightLayout = useSavedLayout('angkorgit-desktop-history-right-v1');
  const standardColsRef = useGroupRef();
  const previewColsRef = useGroupRef();
  const previewLeftRef = useGroupRef();
  const desktopColsRef = useGroupRef();
  const desktopHistoryRightRef = useGroupRef();

  const onMainLayoutChanged: typeof mainLayout.onLayoutChanged = (layout, meta) => {
    mainLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onStandardLayoutChanged: typeof standardColsLayout.onLayoutChanged = (layout, meta) => {
    standardColsLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onPreviewColsChanged: typeof previewColsLayout.onLayoutChanged = (layout, meta) => {
    previewColsLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onPreviewLeftChanged: typeof previewLeftLayout.onLayoutChanged = (layout, meta) => {
    previewLeftLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onDesktopColsChanged: typeof desktopColsLayout.onLayoutChanged = (layout, meta) => {
    desktopColsLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };
  const onDesktopHistoryRightChanged: typeof desktopHistoryRightLayout.onLayoutChanged = (
    layout,
    meta,
  ) => {
    desktopHistoryRightLayout.onLayoutChanged(layout, meta);
    scheduleBootLayout(workspaceLayout, terminalOpen);
  };

  useLayoutEffect(() => {
    if (workspaceLayoutResetRequest?.mode === 'standard') {
      clearSavedLayouts(OLD_STANDARD_COLS_KEY, NEW_STANDARD_COLS_KEY);
      standardColsRef.current?.setLayout(STANDARD_DEFAULT_LAYOUT);
      scheduleBootLayout('standard', terminalOpen);
    } else if (workspaceLayoutResetRequest?.mode === 'preview') {
      clearSavedLayouts(PREVIEW_COLS_KEY, PREVIEW_LEFT_KEY);
      previewColsRef.current?.setLayout(PREVIEW_DEFAULT_LAYOUT);
      previewLeftRef.current?.setLayout(PREVIEW_LEFT_DEFAULT_LAYOUT);
      scheduleBootLayout('preview', terminalOpen);
    } else if (workspaceLayoutResetRequest?.mode === 'desktop') {
      clearSavedLayouts(
        DESKTOP_COLS_KEY,
        DESKTOP_HISTORY_RIGHT_KEY,
        DESKTOP_CHANGES_KEY,
        DESKTOP_HISTORY_KEY,
      );
      desktopColsRef.current?.setLayout(DESKTOP_DEFAULT_LAYOUT);
      desktopHistoryRightRef.current?.setLayout(DESKTOP_HISTORY_RIGHT_DEFAULT_LAYOUT);
      scheduleBootLayout('desktop', terminalOpen);
    }
  }, [
    workspaceLayoutResetRequest,
    standardColsRef,
    previewColsRef,
    previewLeftRef,
    desktopColsRef,
    desktopHistoryRightRef,
    terminalOpen,
  ]);

  const graph = (
    <GraphPane
      repoPath={repoPath}
      covered={view.graphCovered}
      rangeDiff={rangeDiff}
      centerEditor={centerEditor}
    />
  );

  const fileDock = (
    <Island id="file-view" label="File view">
      <FileViewHost fileView={fileView} browserView={browserView} multiDiff={multiDiff} empty />
    </Island>
  );

  const desktopColumns = (
    <Group
      orientation="horizontal"
      id="angkorgit-desktop-cols-v1"
      groupRef={desktopColsRef}
      defaultLayout={desktopColsLayout.defaultLayout}
      onLayoutChanged={onDesktopColsChanged}
      className="h-full"
    >
      <Panel id="left" defaultSize="32%" minSize={DESKTOP_LEFT_MIN_PX}>
        <Island id="desktop-sidebar" label={desktopSurface === 'changes' ? 'Changes' : 'History'}>
          <div className="flex h-full min-h-0 flex-col">
            <DesktopSurfaceTabs surface={desktopSurface} />
            <div className="relative min-h-0 flex-1">
              {desktopSurface === 'changes' ? (
                <div className="h-full">
                  <Inspector />
                </div>
              ) : null}
              <Activity mode={desktopSurface === 'history' ? 'visible' : 'hidden'}>
                <div className="h-full">{graph}</div>
              </Activity>
            </div>
          </div>
        </Island>
      </Panel>
      <ResizeSeparator className="w-1.5" />
      <Panel id="right" defaultSize="68%" minSize="22%">
        {desktopSurface === 'changes' ? (
          fileDock
        ) : (
          <Group
            orientation="horizontal"
            id="angkorgit-desktop-history-right-v1"
            groupRef={desktopHistoryRightRef}
            defaultLayout={desktopHistoryRightLayout.defaultLayout}
            onLayoutChanged={onDesktopHistoryRightChanged}
            className="h-full"
          >
            <Panel
              id="inspector"
              defaultSize="32%"
              minSize={STANDARD_INSPECTOR_MIN_PX}
              maxSize="50%"
            >
              <Island id="inspector" label="Inspector">
                <Inspector />
              </Island>
            </Panel>
            <ResizeSeparator className="w-1.5" />
            <Panel id="diff" defaultSize="68%" minSize="22%">
              {fileDock}
            </Panel>
          </Group>
        )}
      </Panel>
    </Group>
  );

  const columns = view.showDiffDock ? (
    workspaceLayout === 'desktop' ? (
      desktopColumns
    ) : workspaceLayout === 'preview' ? (
      <Group
        orientation="horizontal"
        id="angkorgit-preview-cols-v1"
        groupRef={previewColsRef}
        defaultLayout={previewColsLayout.defaultLayout}
        onLayoutChanged={onPreviewColsChanged}
        className="h-full"
      >
        <Panel id="left" defaultSize="20%" minSize={PREVIEW_LEFT_MIN_PX}>
          <Group
            orientation="vertical"
            id="angkorgit-preview-left-v1"
            groupRef={previewLeftRef}
            defaultLayout={previewLeftLayout.defaultLayout}
            onLayoutChanged={onPreviewLeftChanged}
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
            <FileViewHost
              fileView={fileView}
              browserView={browserView}
              multiDiff={multiDiff}
              empty
            />
          </Island>
        </Panel>
      </Group>
    ) : (
      <Group
        orientation="horizontal"
        id="angkorgit-standard-cols-v1"
        groupRef={standardColsRef}
        defaultLayout={standardColsLayout.defaultLayout}
        onLayoutChanged={onStandardLayoutChanged}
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
            <FileViewHost
              fileView={fileView}
              browserView={browserView}
              multiDiff={multiDiff}
              empty
            />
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
    <div
      className="h-full bg-canvas"
      data-workspace-layout={workspaceLayout}
      data-desktop-surface={workspaceLayout === 'desktop' ? desktopSurface : undefined}
    >
      <Group
        orientation="vertical"
        id="angkorgit-preview-v3"
        defaultLayout={mainLayout.defaultLayout}
        onLayoutChanged={onMainLayoutChanged}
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
